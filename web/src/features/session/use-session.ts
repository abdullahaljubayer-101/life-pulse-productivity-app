import type { Profile } from "@life-pulse/shared";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createContext, use } from "react";
import { useNavigate } from "react-router";
import { endSession, sessionQuery } from "./session.ts";

export const useSession = () => useQuery(sessionQuery);

export const ProfileContext = createContext<Profile | null>(null);

/** The person who is logged in. Only for pages inside `NeedsSession`. */
export function useProfile(): Profile {
  const profile = use(ProfileContext);
  if (!profile) throw new Error("This page is not inside NeedsSession");
  return profile;
}

/** What a page can hand to the next one. */
export interface PageState {
  /** Shown once at the top. */
  notice?: string;
  /** Where somebody wanted to go before the log-in. */
  from?: string;
}

/** After every way to log in. The next page asks the API again who this is. */
export function useArrive() {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  return (to: string, state?: PageState) => {
    queryClient.clear();
    return navigate(to, { replace: true, state });
  };
}

/** After every way to leave. `NeedsSession` then goes to the first page and says what has happened. */
export function useLeave() {
  const queryClient = useQueryClient();
  return (farewell: string) => endSession(queryClient, farewell);
}
