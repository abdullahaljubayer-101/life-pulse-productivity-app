import { accountTexts, profileSchema, type Profile } from "@life-pulse/shared";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { View } from "react-native";
import { sendToApi } from "../../api/client.ts";
import { AppText } from "../../components/app-text.tsx";
import { Avatar } from "../../components/avatar.tsx";
import { Button } from "../../components/button.tsx";
import { ErrorText } from "../../components/error-text.tsx";
import { saveProfile } from "../session/session.ts";
import { useProfile } from "../session/use-session.ts";
import { choosePhoto } from "./choose-photo.ts";

export function PhotoPart() {
  const { name, photoUrl } = useProfile();
  const queryClient = useQueryClient();

  const change = useMutation({
    mutationFn: async (action: "choose" | "remove"): Promise<Profile | null> => {
      if (action === "remove") return sendToApi("DELETE", "/me/photo", profileSchema);
      const photo = await choosePhoto();
      if (!photo) return null;
      const form = new FormData();
      form.append("photo", photo);
      return sendToApi("PUT", "/me/photo", profileSchema, form);
    },
    onSuccess: (saved) => saved && saveProfile(queryClient, saved, ["photoUrl"]),
  });

  return (
    <View className="gap-3">
      <View className="flex-row flex-wrap items-center gap-4">
        <Avatar name={name} photoUrl={photoUrl} size={88} />
        <View className="shrink flex-row flex-wrap gap-2.5">
          <Button
            title={photoUrl ? "Change photo" : "Add a photo"}
            look="outline"
            disabled={change.isPending}
            onPress={() => change.mutate("choose")}
          />
          {photoUrl && (
            <Button title="Remove photo" look="quiet" disabled={change.isPending} onPress={() => change.mutate("remove")} />
          )}
        </View>
      </View>
      {change.error ? (
        <ErrorText>{change.error.message}</ErrorText>
      ) : (
        <AppText accessibilityLiveRegion="polite" color="quiet" className="text-sm">
          {change.isPending ? "Saving the photo" : change.data ? "Saved." : accountTexts.photoHint}
        </AppText>
      )}
    </View>
  );
}
