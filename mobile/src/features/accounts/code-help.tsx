import { codeSentSchema } from "@life-pulse/shared";
import { useMutation } from "@tanstack/react-query";
import { View } from "react-native";
import { sendToApi } from "../../api/client.ts";
import { AppText } from "../../components/app-text.tsx";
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
    <View className="gap-3">
      <View className="flex-row flex-wrap gap-2.5">
        <Button title="Send a new code" look="quiet" disabled={sendAgain.isPending} onPress={() => sendAgain.mutate()} />
        <Button title="Use another email" look="quiet" onPress={() => waitFor(null)} />
      </View>
      {sendAgain.isSuccess && (
        <AppText accessibilityLiveRegion="polite">A new code is on its way. Only the newest one works here.</AppText>
      )}
      {sendAgain.error && <ErrorText>{sendAgain.error.message}</ErrorText>}
    </View>
  );
}
