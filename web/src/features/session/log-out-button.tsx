import { accountTexts, doneSchema } from "@life-pulse/shared";
import { useMutation } from "@tanstack/react-query";
import { sendToApi } from "../../api/client.ts";
import type { ButtonLook } from "../../components/button-look.ts";
import { Button } from "../../components/button.tsx";
import { ErrorText } from "../../components/error-text.tsx";
import { useLeave, useProfile } from "./use-session.ts";

/** Ends the session on this device. For a demo visitor, the visit ends with it. */
export function LogOutButton({ look = "outline" }: { look?: ButtonLook }) {
  const { demo } = useProfile();
  const leave = useLeave();
  const logOut = useMutation({
    mutationFn: () => sendToApi("POST", "/auth/sign-out", doneSchema),
    onSuccess: () => leave(demo ? accountTexts.leftDemo : accountTexts.loggedOut),
  });
  return (
    <>
      <Button look={look} disabled={logOut.isPending} onClick={() => logOut.mutate()}>
        {demo ? "Leave the demo" : "Log out"}
      </Button>
      {logOut.error && <ErrorText>{logOut.error.message}</ErrorText>}
    </>
  );
}
