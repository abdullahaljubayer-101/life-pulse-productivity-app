import { accountTexts, doneSchema } from "@life-pulse/shared";
import { useMutation } from "@tanstack/react-query";
import { sendToApi } from "../../api/client.ts";
import type { ButtonLook } from "../../components/button-look.ts";
import { Button } from "../../components/button.tsx";
import { ErrorText } from "../../components/error-text.tsx";
import { useLeave, useProfile } from "./use-session.ts";

/** Ends the session on this device. For a demo visitor, the visit ends with it. A guest leaves the group. */
export function LogOutButton({ look = "outline" }: { look?: ButtonLook }) {
  const { demo } = useProfile();
  const leave = useLeave();
  const [name, farewell] = demo?.isGuest ? ["Leave", accountTexts.guestLeft] : demo ? ["Leave the demo", accountTexts.leftDemo] : ["Log out", accountTexts.loggedOut];
  const logOut = useMutation({
    mutationFn: () => sendToApi("POST", "/auth/sign-out", doneSchema),
    onSuccess: () => leave(farewell),
  });
  return (
    <>
      <Button look={look} disabled={logOut.isPending} onClick={() => logOut.mutate()}>
        {name}
      </Button>
      {logOut.error && <ErrorText>{logOut.error.message}</ErrorText>}
    </>
  );
}
