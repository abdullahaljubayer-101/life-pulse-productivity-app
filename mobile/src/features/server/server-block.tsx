import { healthSchema } from "@life-pulse/shared";
import { useQuery } from "@tanstack/react-query";
import { CircleCheck } from "lucide-react-native";
import { View } from "react-native";
import { getFromApi } from "../../api/client.ts";
import { AppText } from "../../components/app-text.tsx";
import { Block } from "../../components/block.tsx";
import { Button } from "../../components/button.tsx";
import { Icon } from "../../components/icon.tsx";
import { Loading } from "../../components/loading.tsx";

/** Shows at once that something is going on, because the API needs up to 3 seconds when it has to start first. */
export function ServerBlock() {
  const { data, error, isFetching, refetch } = useQuery({
    queryKey: ["health"],
    queryFn: () => getFromApi("/health", healthSchema),
  });

  return (
    <Block color="quietSurface" className="min-h-24 justify-center">
      {isFetching ? (
        <Loading text="Waking up the server. This can take a few seconds." />
      ) : error ? (
        <View className="gap-3">
          <AppText accessibilityRole="alert">{error.message}</AppText>
          <Button title="Try again" onPress={() => void refetch()} className="self-start" />
        </View>
      ) : (
        <View className="flex-row items-center gap-4">
          <Icon icon={CircleCheck} />
          <AppText accessibilityLiveRegion="polite" className="shrink text-base">
            {data?.database === "memory"
              ? "The server is ready. It keeps its data only in memory."
              : "The server is ready."}
          </AppText>
        </View>
      )}
    </Block>
  );
}
