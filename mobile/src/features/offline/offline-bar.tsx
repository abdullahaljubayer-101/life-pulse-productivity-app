import { offlineBarText } from "@life-pulse/shared";
import { useRouter } from "expo-router";
import { ChevronRight, CloudOff } from "lucide-react-native";
import { useSyncExternalStore } from "react";
import { Pressable } from "react-native";
import { AppText } from "../../components/app-text.tsx";
import { Icon } from "../../components/icon.tsx";
import { useChats, useLoopState, usePlanState } from "../plans/use-plans.ts";
import { network } from "./network.ts";

/**
 * One bar for everything that is not on the server: that there is no internet, how many changes wait for it, and the way
 * to the ones that were refused. Without any of it, there is no bar.
 */
export function OfflineBar() {
  const router = useRouter();
  const isConnected = useSyncExternalStore(network.subscribe, network.isConnected);
  const { problem } = useLoopState();
  const { waitingCount, notSaved } = usePlanState();
  const { unsentCount } = useChats();
  const refusedCount = notSaved.reduce((sum, { changes }) => sum + changes.length, 0);
  const text = offlineBarText({ isConnected, problem, waitingCount: waitingCount + unsentCount, refusedCount });
  if (!text) return null;
  const isRefused = refusedCount > 0;
  const color = isRefused ? "inverse" : "text";
  return (
    <Pressable
      accessibilityRole={isRefused ? "link" : "text"}
      testID="offline-bar"
      disabled={!isRefused}
      onPress={() => router.push("/not-saved")}
      className={`min-h-11 flex-row items-center gap-3 px-5 py-2 active:opacity-90 ${isRefused ? "bg-error" : "bg-quiet-surface"}`}
    >
      {!isRefused && <Icon icon={CloudOff} size={18} />}
      {/* The bar is on many pages, so with very big letters it must leave room. */}
      <AppText maxFontSizeMultiplier={1.4} accessibilityLiveRegion="polite" weight={isRefused ? "medium" : "regular"} color={color} className="flex-1 text-sm">
        {text}
      </AppText>
      {isRefused && <Icon icon={ChevronRight} size={18} color="background" />}
    </Pressable>
  );
}
