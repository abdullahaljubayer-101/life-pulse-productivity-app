import { unreadText } from "@life-pulse/shared";
import { View } from "react-native";
import { AppText } from "./app-text.tsx";

/** A small round number. What it means stands in the label of the button or link around it. Blocks are bright in the dark theme too, so there it stays black. */
export function Unread({ count, isOnBlock = false }: { count: number; isOnBlock?: boolean }) {
  if (count === 0) return null;
  return (
    <View className={`h-6 min-w-6 shrink-0 items-center justify-center rounded-full px-1.5 ${isOnBlock ? "bg-on-block" : "bg-text"}`}>
      <AppText allowFontScaling={false} weight="semibold" color={isOnBlock ? "white" : "inverse"} className="text-xs">
        {unreadText(count)}
      </AppText>
    </View>
  );
}
