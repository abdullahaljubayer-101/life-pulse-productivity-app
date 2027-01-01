import { accountTexts, sessionSchema, type Profile } from "@life-pulse/shared";
import { queryOptions, type QueryClient } from "@tanstack/react-query";
import { getFromApi } from "../../api/client.ts";
import { stopChats } from "../chat/rooms.ts";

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
    return profile ? { profile, farewell: null } : ended(client.getQueryData<Session>(key));
  },
  staleTime: 60_000,
});

/** A demo ends by itself, so a visitor needs to hear why the page has changed. */
const ended = (before: Session | undefined): Session => ({
  profile: null,
  farewell: before?.farewell ?? farewellOf(before?.profile?.demo),
});

const farewellOf = (demo: Profile["demo"] | undefined): string | null => (demo ? (demo.isGuest ? accountTexts.guestOver : accountTexts.demoOver) : null);

/** Forgets everything that belongs to the person before. */
export function endSession(queryClient: QueryClient, farewell?: string): void {
  stopChats(queryClient);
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
