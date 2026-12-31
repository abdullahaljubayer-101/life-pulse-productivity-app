import { accountTexts, profileSchema, type Profile } from "@life-pulse/shared";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useRef } from "react";
import { sendToApi } from "../../api/client.ts";
import { Avatar } from "../../components/avatar.tsx";
import { Button } from "../../components/button.tsx";
import { ErrorText } from "../../components/error-text.tsx";
import { saveProfile } from "../session/session.ts";
import { useProfile } from "../session/use-session.ts";
import { shrinkPhoto } from "./shrink-photo.ts";

export function PhotoPart() {
  const { name, photoUrl } = useProfile();
  const queryClient = useQueryClient();
  const input = useRef<HTMLInputElement>(null);

  /** `null` removes the photo. */
  const change = useMutation({
    mutationFn: async (file: File | null): Promise<Profile> => {
      if (!file) return sendToApi("DELETE", "/me/photo", profileSchema);
      const form = new FormData();
      form.set("photo", await shrinkPhoto(file), "photo.jpg");
      return sendToApi("PUT", "/me/photo", profileSchema, form);
    },
    onSuccess: (saved) => saveProfile(queryClient, saved, ["photoUrl"]),
  });

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-4">
        <Avatar name={name} photoUrl={photoUrl} size={88} />
        <div className="flex flex-wrap gap-2.5">
          <Button look="outline" disabled={change.isPending} onClick={() => input.current?.click()}>
            {photoUrl ? "Change photo" : "Add a photo"}
          </Button>
          {photoUrl && (
            <Button look="quiet" disabled={change.isPending} onClick={() => change.mutate(null)}>
              Remove photo
            </Button>
          )}
        </div>
        <input
          ref={input}
          type="file"
          accept="image/*"
          aria-label="Photo"
          tabIndex={-1}
          className="hidden"
          onChange={(event) => {
            const [file] = event.target.files ?? [];
            if (file) change.mutate(file);
            // So the same file can be chosen again after a problem.
            event.target.value = "";
          }}
        />
      </div>
      {change.error ? (
        <ErrorText>{change.error.message}</ErrorText>
      ) : (
        <p role="status" className="text-sm text-quiet-text">
          {change.isPending ? "Saving the photo" : change.isSuccess ? "Saved." : accountTexts.photoHint}
        </p>
      )}
    </div>
  );
}
