import type { Profile, SignedIn } from "@life-pulse/shared";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouter, type Href } from "expo-router";
import { createContext, use } from "react";
import { endSession, sessionQuery, startSession } from "./session.ts";

export const useSession = () => useQuery(sessionQuery);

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
  return (farewell: string) => endSession(queryClient, farewell);
}

/** What the first page says after somebody has left. It does not ask the API. */
export function useFarewell(): string | null {
  return useQuery({ ...sessionQuery, enabled: false }).data?.farewell ?? null;
}
