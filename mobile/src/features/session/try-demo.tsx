import { accountTexts, offlineTexts, signedInSchema } from "@life-pulse/shared";
import { useMutation } from "@tanstack/react-query";
import { useState } from "react";
import { View } from "react-native";
import { sendToApi } from "../../api/client.ts";
import { AppText } from "../../components/app-text.tsx";
import { Button } from "../../components/button.tsx";
import { ErrorText } from "../../components/error-text.tsx";
import { phone } from "../offline/phone.ts";
import { useArrive, useWaitingForLogin } from "./use-session.ts";

/** Opens the private demo with one tap. If changes of a real person still wait on this phone, it asks first. */
export function TryDemo() {
  const arrive = useArrive();
  const waiting = useWaitingForLogin();
  const [isAsking, setIsAsking] = useState(false);
  const start = useMutation({
    mutationFn: () => {
      // With it, "today" in the demo is also today for the visitor.
      const { timeZone } = Intl.DateTimeFormat().resolvedOptions();
      return sendToApi("POST", "/demo", signedInSchema, { timeZone });
    },
    onSuccess: (answer) => {
      phone.forgetAll();
      return arrive(answer, "/home");
    },
  });
  const error = start.error && <ErrorText>{start.error.message}</ErrorText>;

  if (isAsking && waiting > 0) {
    return (
      <View className="gap-4 rounded-block bg-quiet-surface p-5">
        <AppText accessibilityLiveRegion="polite">{offlineTexts.othersDemo(waiting)}</AppText>
        {error}
        <View className="flex-row flex-wrap gap-2.5">
          <Button title={offlineTexts.othersConfirm(waiting)} look="danger" disabled={start.isPending} onPress={() => start.mutate()} />
          <Button title="Go back" look="outline" disabled={start.isPending} onPress={() => setIsAsking(false)} />
        </View>
      </View>
    );
  }
  return (
    <View className="gap-2">
      <Button
        title="Try the demo"
        disabled={start.isPending}
        onPress={() => (waiting > 0 ? setIsAsking(true) : start.mutate())}
        className="min-h-14"
      />
      {error}
      <AppText accessibilityLiveRegion="polite" color="quiet" className="text-center text-sm">
        {start.isPending ? accountTexts.startingDemo : accountTexts.demoHint}
      </AppText>
    </View>
  );
}
