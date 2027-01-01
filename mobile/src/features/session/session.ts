import { accountTexts, sessionSchema, type Profile, type SignedIn } from "@life-pulse/shared";
import { queryOptions, type QueryClient } from "@tanstack/react-query";
import { getFromApi } from "../../api/client.ts";
import { cancelReminders } from "../notifications/plan-reminders.ts";
import { endOldSessions, keepOldSession } from "./old-sessions.ts";
import { safeStore } from "./safe-store.ts";
import { phone } from "../offline/phone.ts";
import { removeExports } from "../settings/export-file.ts";
import { showTheme } from "./theme.ts";

/** Who uses the app now. */
export interface Session {
  profile: Profile | null;
  /** Why nobody is logged in any more. The first page shows it. */
  farewell: string | null;
  /** How many changes of somebody else still wait on this phone. The one who has just logged in decides about them. */
  inTheWay?: number;
}

const key = ["session"];

export const sessionQuery = queryOptions({
  queryKey: key,
  queryFn: async ({ client }): Promise<Session> => {
    // The file could not be opened when the app has started, and now somebody has tried again.
    const opened = phone.isStarted ? null : startPhone(client).profile;
    if (opened) return { profile: opened, farewell: null };
    const session = safeStore.read("session");
    // Without a key nobody is logged in, and the phone knows that also without internet.
    const { profile } = session ? await getFromApi("/session", sessionSchema) : { profile: null };
    if (!profile || !session) {
      await forgetSession();
      return ended(client.getQueryData<Session>(key));
    }
    const inTheWay = phone.welcome(profile, session);
    return inTheWay > 0 ? { profile: null, farewell: null, inTheWay } : { profile, farewell: null };
  },
  staleTime: 60_000,
});

/** When the app opens. Somebody who was here before sees the plans at once, and the API is asked a moment later. */
export async function openSession(queryClient: QueryClient): Promise<void> {
  const { profile, isDemoOver } = startPhone(queryClient);
  if (profile) queryClient.setQueryData<Session>(key, { profile, farewell: null }, { updatedAt: 0 });
  if (isDemoOver) await endSession(queryClient, accountTexts.demoOver);
}
const startPhone = (queryClient: QueryClient) =>
  phone.start(safeStore.read("session"), {
    onLoginOver: () => void endSession(queryClient),
    onDemoOver: () => void endSession(queryClient, accountTexts.demoOver),
  });

/** A demo ends by itself, so a visitor needs to hear why the page has changed. */
const ended = (before: Session | undefined): Session => ({
  profile: null,
  farewell: before?.farewell ?? (before?.profile?.demo ? accountTexts.demoOver : null),
});

/** Keeps what the API gives after every way to log in. A demo gives no `deviceToken`, so the one before stays. */
export async function startSession(queryClient: QueryClient, { token, deviceToken }: SignedIn): Promise<void> {
  phone.end();
  await safeStore.write("session", token);
  if (deviceToken) await safeStore.write("device", deviceToken);
  queryClient.clear();
}

/** What the phone keeps outside of the pages. A session can also end on another device, or because a demo day is over. */
async function forgetSession(): Promise<void> {
  phone.end();
  // The key opens nothing any more.
  await safeStore.write("session", null);
  cancelReminders();
}

/** Forgets everything that belongs to the person before. Only what was not sent yet waits for this person, where nobody sees it. */
export async function endSession(queryClient: QueryClient, farewell?: string): Promise<void> {
  await forgetSession();
  // The next person on this phone may like another theme.
  showTheme("system");
  removeExports();
  queryClient.removeQueries({ predicate: ({ queryKey }) => queryKey[0] !== key[0] });
  queryClient.setQueryData<Session>(key, (before) => (farewell ? { profile: null, farewell } : ended(before)));
}

/** Somebody leaves on purpose. Everything is gone at once, also without internet and also what was not sent. */
export async function leaveSession(queryClient: QueryClient, farewell: string): Promise<void> {
  await keepForEnd();
  phone.forgetAll();
  await endSession(queryClient, farewell);
  endOldSessions();
}

/** The one who has just logged in does not want that the changes of somebody else are deleted. So they stay, and this login ends. */
export async function goAwayAgain(queryClient: QueryClient): Promise<void> {
  await keepForEnd();
  await endSession(queryClient, accountTexts.loggedOut);
  endOldSessions();
}

async function keepForEnd(): Promise<void> {
  const session = safeStore.read("session");
  if (session) await keepOldSession(session);
}

/**
 * Keeps what the API has saved. It takes only the named fields: an answer about the photo can be older than one about
 * the theme, and then its theme is an old one. A late answer for the person before changes nothing.
 */
export function saveProfile(queryClient: QueryClient, saved: Profile, fields: (keyof Profile)[]): void {
  queryClient.setQueryData<Session>(key, (now) => {
    if (now?.profile?.id !== saved.id) return now;
    const news = Object.fromEntries(fields.map((field) => [field, saved[field]]));
    const profile = { ...now.profile, ...news };
    phone.saveProfile(profile);
    return { ...now, profile };
  });
}
