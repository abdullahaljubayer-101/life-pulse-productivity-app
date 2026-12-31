import { accountTexts, sessionSchema, type Profile } from "@life-pulse/shared";
import { queryOptions, type QueryClient } from "@tanstack/react-query";
import { getFromApi } from "../../api/client.ts";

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
  farewell: before?.farewell ?? (before?.profile?.demo ? accountTexts.demoOver : null),
});

/** Forgets everything that belongs to the person before. */
export function endSession(queryClient: QueryClient, farewell?: string): void {
  queryClient.removeQueries({ predicate: ({ queryKey }) => queryKey[0] !== key[0] });
  queryClient.setQueryData<Session>(key, (before) => (farewell ? { profile: null, farewell } : ended(before)));
}

export function saveProfile(queryClient: QueryClient, profile: Profile): void {
  queryClient.setQueryData<Session>(key, { profile, farewell: null });
}
