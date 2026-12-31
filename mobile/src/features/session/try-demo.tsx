import { accountTexts, signedInSchema } from "@life-pulse/shared";
import { useMutation } from "@tanstack/react-query";
import { View } from "react-native";
import { sendToApi } from "../../api/client.ts";
import { AppText } from "../../components/app-text.tsx";
import { Button } from "../../components/button.tsx";
import { ErrorText } from "../../components/error-text.tsx";
import { useArrive } from "./use-session.ts";

/** Opens the private demo with one tap. */
export function TryDemo() {
  const arrive = useArrive();
  const start = useMutation({
    mutationFn: () => {
      // With it, "today" in the demo is also today for the visitor.
      const { timeZone } = Intl.DateTimeFormat().resolvedOptions();
      return sendToApi("POST", "/demo", signedInSchema, { timeZone });
    },
    onSuccess: (answer) => arrive(answer, "/home"),
  });

  return (
    <View className="gap-2">
      <Button title="Try the demo" disabled={start.isPending} onPress={() => start.mutate()} className="min-h-14" />
      {start.error && <ErrorText>{start.error.message}</ErrorText>}
      <AppText accessibilityLiveRegion="polite" color="quiet" className="text-center text-sm">
        {start.isPending ? accountTexts.startingDemo : accountTexts.demoHint}
      </AppText>
    </View>
  );
}
