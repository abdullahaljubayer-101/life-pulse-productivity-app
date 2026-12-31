import { profileSchema, type ChangeProfile } from "@life-pulse/shared";
import { useQueryClient } from "@tanstack/react-query";
import { sendToApi } from "../../api/client.ts";
import { useQuickChange } from "../../api/quick-changes.ts";
import { plansKey } from "../plans/plans.ts";
import { saveProfile, sessionQuery } from "../session/session.ts";
import { useProfile } from "../session/use-session.ts";

/** Each choice is saved at once, and shows at once. If it could not be saved, it goes back. */
export function useChangeProfile() {
  const { id } = useProfile();
  const queryClient = useQueryClient();
  return useQuickChange({
    kind: "profile",
    id,
    send: (change: ChangeProfile) => sendToApi("PATCH", "/me", profileSchema, change),
    keep: (saved, change) => {
      saveProfile(queryClient, saved, Object.keys(change) as (keyof ChangeProfile)[]);
      // Money is about another currency then, and "today" can be another day. No page may show what was before.
      if (!change.currency && !change.timeZone) return;
      queryClient.removeQueries({ queryKey: plansKey, type: "inactive" });
      void queryClient.invalidateQueries({ queryKey: plansKey });
    },
    reads: [sessionQuery.queryKey],
  });
}
