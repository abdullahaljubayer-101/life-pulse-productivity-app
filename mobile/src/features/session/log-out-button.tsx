import { accountTexts } from "@life-pulse/shared";
import type { ButtonLook } from "../../components/button.tsx";
import { LeaveButton } from "./leave-button.tsx";
import { useLeave, useProfile } from "./use-session.ts";

interface LogOutButtonProps {
  look?: ButtonLook;
  className?: string;
}

/** Ends the session on this phone, also without internet. For a demo visitor, the visit ends with it. */
export function LogOutButton({ look = "outline", className }: LogOutButtonProps) {
  const { demo } = useProfile();
  const leave = useLeave();
  return (
    <LeaveButton
      title={demo ? "Leave the demo" : "Log out"}
      look={look}
      className={className}
      leave={() => leave(demo ? accountTexts.leftDemo : accountTexts.loggedOut)}
      isWithoutQuestion={demo !== null}
    />
  );
}
