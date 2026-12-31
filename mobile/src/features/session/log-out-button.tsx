import { accountTexts, doneSchema } from "@life-pulse/shared";
import { useMutation } from "@tanstack/react-query";
import { sendToApi } from "../../api/client.ts";
import { Button, type ButtonLook } from "../../components/button.tsx";
import { ErrorText } from "../../components/error-text.tsx";
import { useLeave, useProfile } from "./use-session.ts";

interface LogOutButtonProps {
  look?: ButtonLook;
  className?: string;
}

/** Ends the session on this phone. For a demo visitor, the visit ends with it. */
export function LogOutButton({ look = "outline", className }: LogOutButtonProps) {
  const { demo } = useProfile();
  const leave = useLeave();
  const logOut = useMutation({
    mutationFn: () => sendToApi("POST", "/auth/sign-out", doneSchema),
    onSuccess: () => leave(demo ? accountTexts.leftDemo : accountTexts.loggedOut),
  });
  return (
    <>
      <Button
        title={demo ? "Leave the demo" : "Log out"}
        look={look}
        disabled={logOut.isPending}
        onPress={() => logOut.mutate()}
        className={className}
      />
      {logOut.error && <ErrorText>{logOut.error.message}</ErrorText>}
    </>
  );
}
