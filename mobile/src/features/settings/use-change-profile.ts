import { profileSchema, type ChangeProfile } from "@life-pulse/shared";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { sendToApi } from "../../api/client.ts";
import { saveProfile } from "../session/session.ts";
import { useProfile } from "../session/use-session.ts";

/** Each choice shows at once. If it could not be saved, it goes back. */
export function useChangeProfile() {
  const profile = useProfile();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (change: ChangeProfile) => sendToApi("PATCH", "/me", profileSchema, change),
    onMutate: (change) => saveProfile(queryClient, { ...profile, ...change }),
    onSuccess: (saved) => saveProfile(queryClient, saved),
    onError: () => saveProfile(queryClient, profile),
  });
}
