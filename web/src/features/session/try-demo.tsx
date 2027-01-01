import { accountTexts, signedInSchema } from "@life-pulse/shared";
import { useMutation } from "@tanstack/react-query";
import { sendToApi } from "../../api/client.ts";
import { Button } from "../../components/button.tsx";
import { ErrorText } from "../../components/error-text.tsx";
import type { ButtonLook } from "../../components/button-look.ts";
import { keepInvite } from "../groups/waiting-invite.ts";
import { useArrive } from "./use-session.ts";

/** Opens the private demo with one tap. */
export function TryDemo({ look }: { look?: ButtonLook }) {
  const arrive = useArrive();
  const start = useMutation({
    mutationFn: () => {
      // With it, "today" in the demo is also today for the visitor.
      const { timeZone } = Intl.DateTimeFormat().resolvedOptions();
      // An invite link that waits for an account is not for the demo.
      keepInvite(null);
      return sendToApi("POST", "/demo", signedInSchema, { timeZone });
    },
    onSuccess: () => arrive("/home"),
  });

  return (
    <div className="flex flex-col gap-3">
      <Button look={look} className="min-h-14 text-lg" disabled={start.isPending} onClick={() => start.mutate()}>
        Try the demo
      </Button>
      {start.error && <ErrorText>{start.error.message}</ErrorText>}
      <p role="status" className="text-balance text-center text-sm text-quiet-text">
        {start.isPending ? accountTexts.startingDemo : accountTexts.demoHint}
      </p>
    </div>
  );
}
