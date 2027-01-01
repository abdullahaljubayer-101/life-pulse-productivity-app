import { offlineTexts } from "@life-pulse/shared";
import { useMutation } from "@tanstack/react-query";
import { useState } from "react";
import { View } from "react-native";
import { AppText } from "../../components/app-text.tsx";
import { Button, type ButtonLook } from "../../components/button.tsx";
import { ErrorText } from "../../components/error-text.tsx";
import { phone } from "../offline/phone.ts";

interface LeaveButtonProps {
  title: string;
  look?: ButtonLook;
  className?: string;
  /** Logs out. What is not sent by then is gone. */
  leave: () => Promise<unknown>;
  /** For a demo, where nothing stays anyway. */
  isWithoutQuestion?: boolean;
}

/** Sends the last changes before somebody logs out. If that does not work, it says what would be lost, and asks. */
export function LeaveButton({ title, look, className, leave, isWithoutQuestion = false }: LeaveButtonProps) {
  const [unsent, setUnsent] = useState(0);
  const logOut = useMutation({
    mutationFn: async (isSure: boolean) => {
      const count = isSure ? 0 : await phone.sendAll();
      if (count === 0) await leave();
      return count;
    },
    onSuccess: setUnsent,
  });
  const error = logOut.error && <ErrorText>{logOut.error.message}</ErrorText>;
  if (unsent > 0) {
    return (
      <View className="w-full gap-4 rounded-block bg-quiet-surface p-5">
        <AppText accessibilityLiveRegion="polite">{offlineTexts.logOut(unsent)}</AppText>
        {error}
        <View className="flex-row flex-wrap gap-2.5">
          <Button title="Stay" onPress={() => setUnsent(0)} />
          <Button title="Log out and delete" look="danger" disabled={logOut.isPending} onPress={() => logOut.mutate(true)} />
        </View>
      </View>
    );
  }
  return (
    <>
      <Button title={title} look={look} disabled={logOut.isPending} onPress={() => logOut.mutate(isWithoutQuestion)} className={className} />
      {logOut.isPending && !isWithoutQuestion && <AppText color="quiet" accessibilityLiveRegion="polite">{offlineTexts.trying}</AppText>}
      {error}
    </>
  );
}
