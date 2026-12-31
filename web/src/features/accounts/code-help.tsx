import { codeSentSchema } from "@life-pulse/shared";
import { useMutation } from "@tanstack/react-query";
import { sendToApi } from "../../api/client.ts";
import { Button } from "../../components/button.tsx";
import { ErrorText } from "../../components/error-text.tsx";
import type { WaitingCode } from "./waiting-code.ts";

interface CodeHelpProps {
  /** Where the code comes from. */
  path: "/auth/sign-up" | "/auth/forgot";
  waiting: WaitingCode;
  waitFor: (code: WaitingCode | null) => void;
}

/** For somebody whose code does not come, or came to the wrong address. */
export function CodeHelp({ path, waiting: { email, name }, waitFor }: CodeHelpProps) {
  const sendAgain = useMutation({
    mutationFn: () => sendToApi("POST", path, codeSentSchema, { email, name }),
    onSuccess: ({ codeId }) => waitFor({ codeId, email, name }),
  });
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap gap-2.5">
        <Button look="quiet" disabled={sendAgain.isPending} onClick={() => sendAgain.mutate()}>
          Send a new code
        </Button>
        <Button look="quiet" onClick={() => waitFor(null)}>
          Use another email
        </Button>
      </div>
      {sendAgain.isSuccess && <p role="status">A new code is on its way. Only the newest one works here.</p>}
      {sendAgain.error && <ErrorText>{sendAgain.error.message}</ErrorText>}
    </div>
  );
}
