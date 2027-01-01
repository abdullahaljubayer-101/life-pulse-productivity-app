import type { ChangeProfile, Profile, SignedIn } from "@life-pulse/shared";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouter, type Href } from "expo-router";
import { createContext, use, useMemo, useSyncExternalStore } from "react";
import { usePendingChanges } from "../../api/quick-changes.ts";
import { phone } from "../offline/phone.ts";
import { leaveSession, sessionQuery, startSession } from "./session.ts";

/** Who is logged in, with the changes that are still on their way to the API. */
export function useSession() {
  const { data, error, isFetching, refetch } = useQuery(sessionQuery);
  const changes = usePendingChanges<ChangeProfile>("profile");
  const { profile } = data ?? {};
  // The theme and the whole app hang on it, so it only gets a new identity when something in it is new.
  const shown = useMemo(
    () => (profile ? changes.reduce<Profile>((before, { change }) => ({ ...before, ...change }), profile) : null),
    [profile, changes],
  );
  return { data: data && { ...data, profile: shown }, error, isFetching, refetch };
}

export const ProfileContext = createContext<Profile | null>(null);

/** The person who is logged in. Only for pages in the folder `(person)`. */
export function useProfile(): Profile {
  const profile = use(ProfileContext);
  if (!profile) throw new Error("This page is not in the folder (person)");
  return profile;
}

/** After every way to log in. The way back to the log-in is gone, and the next page asks the API again who this is. */
export function useArrive() {
  const queryClient = useQueryClient();
  const router = useRouter();
  return async (answer: SignedIn, to: Href) => {
    await startSession(queryClient, answer);
    if (router.canDismiss()) router.dismissAll();
    router.replace(to);
  };
}

/** After every way to leave. The layout of `(person)` then goes to the first page, which says what has happened. */
export function useLeave() {
  const queryClient = useQueryClient();
  return (farewell: string) => leaveSession(queryClient, farewell);
}

/** How many changes wait on this phone for somebody who is not logged in any more. */
export const useWaitingForLogin = (): number => useSyncExternalStore(phone.subscribe, phone.countWaitingForLogin);

/** What the first page says after somebody has left. It does not ask the API. */
export function useFarewell(): string | null {
  return useQuery({ ...sessionQuery, enabled: false }).data?.farewell ?? null;
}
