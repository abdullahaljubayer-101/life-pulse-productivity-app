import type { ChangeProfile, Profile } from "@life-pulse/shared";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createContext, use, useMemo } from "react";
import { useNavigate } from "react-router";
import { usePendingChanges } from "../../api/quick-changes.ts";
import { takeInvitePage } from "../groups/waiting-invite.ts";
import { endSession, sessionQuery } from "./session.ts";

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

/** The person who is logged in. Only for pages inside `NeedsSession`. */
export function useProfile(): Profile {
  const profile = use(ProfileContext);
  if (!profile) throw new Error("This page is not inside NeedsSession");
  return profile;
}

/** A guest of a demo only sees one group. */
export const useIsGuest = (): boolean => useProfile().demo?.isGuest ?? false;

/** What a page can hand to the next one. */
export interface PageState {
  /** Shown once at the top. */
  notice?: string;
  /** Where somebody wanted to go before the log-in. */
  from?: string;
}

/** After every way to log in. The next page asks the API again who this is. An invite link that waits comes first. */
export function useArrive() {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  return (to: string, state?: PageState) => {
    queryClient.clear();
    return navigate(takeInvitePage() ?? to, { replace: true, state });
  };
}

/** After every way to leave. `NeedsSession` then goes to the first page and says what has happened. */
export function useLeave() {
  const queryClient = useQueryClient();
  return (farewell: string) => endSession(queryClient, farewell);
}
