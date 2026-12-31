import { accountTexts, sessionSchema, type Profile, type SignedIn } from "@life-pulse/shared";
import { queryOptions, type QueryClient } from "@tanstack/react-query";
import { getFromApi } from "../../api/client.ts";
import { cancelReminders } from "../notifications/plan-reminders.ts";
import { safeStore } from "./safe-store.ts";
import { removeExports } from "../settings/export-file.ts";
import { showTheme } from "./theme.ts";

/** Who uses the app now. */
export interface Session {
  profile: Profile | null;
  /** Why nobody is logged in any more. The first page shows it. */
  farewell: string | null;
}

const key = ["session"];

export const sessionQuery = queryOptions({
  queryKey: key,
  queryFn: async ({ client }): Promise<Session> => {
    const { profile } = await getFromApi("/session", sessionSchema);
    if (!profile) await forgetSession();
    return profile ? { profile, farewell: null } : ended(client.getQueryData<Session>(key));
  },
  staleTime: 60_000,
});

/** A demo ends by itself, so a visitor needs to hear why the page has changed. */
const ended = (before: Session | undefined): Session => ({
  profile: null,
  farewell: before?.farewell ?? (before?.profile?.demo ? accountTexts.demoOver : null),
});

/** Keeps what the API gives after every way to log in. A demo gives no `deviceToken`, so the one before stays. */
export async function startSession(queryClient: QueryClient, { token, deviceToken }: SignedIn): Promise<void> {
  await safeStore.write("session", token);
  if (deviceToken) await safeStore.write("device", deviceToken);
  queryClient.clear();
}

/** What the phone keeps outside of the pages. A session can also end on another device, or because a demo day is over. */
async function forgetSession(): Promise<void> {
  // The key opens nothing any more.
  await safeStore.write("session", null);
  cancelReminders();
}

/** Forgets everything that belongs to the person before. */
export async function endSession(queryClient: QueryClient, farewell?: string): Promise<void> {
  await forgetSession();
  // The next person on this phone may like another theme.
  showTheme("system");
  removeExports();
  queryClient.removeQueries({ predicate: ({ queryKey }) => queryKey[0] !== key[0] });
  queryClient.setQueryData<Session>(key, (before) => (farewell ? { profile: null, farewell } : ended(before)));
}

/**
 * Keeps what the API has saved. It takes only the named fields: an answer about the photo can be older than one about
 * the theme, and then its theme is an old one. A late answer for the person before changes nothing.
 */
export function saveProfile(queryClient: QueryClient, saved: Profile, fields: (keyof Profile)[]): void {
  queryClient.setQueryData<Session>(key, (now) => {
    if (now?.profile?.id !== saved.id) return now;
    const news = Object.fromEntries(fields.map((field) => [field, saved[field]]));
    return { ...now, profile: { ...now.profile, ...news } };
  });
}
