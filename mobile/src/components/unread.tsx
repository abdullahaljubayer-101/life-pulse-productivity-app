import { unreadText } from "@life-pulse/shared";
import { View } from "react-native";
import { AppText } from "./app-text.tsx";

/** A small round number. What it means stands in the label of the button or link around it. */
export function Unread({ count }: { count: number }) {
  if (count === 0) return null;
  return (
    <View className="h-6 min-w-6 shrink-0 items-center justify-center rounded-full bg-on-block px-1.5">
      <AppText allowFontScaling={false} weight="semibold" color="white" className="text-xs">
        {unreadText(count)}
      </AppText>
    </View>
  );
}
