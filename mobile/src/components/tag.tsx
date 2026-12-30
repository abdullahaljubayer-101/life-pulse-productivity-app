import { View } from "react-native";
import { AppText } from "./app-text.tsx";
import { blockColors, textOn, type BlockColor } from "./block-colors.ts";

/** A small word next to something, like "High". */
export function Tag({ color, title }: { color: BlockColor; title: string }) {
  return (
    <View className={`rounded-full px-3 py-1 ${blockColors[color]}`}>
      <AppText weight="semibold" color={textOn(color)} className="text-sm">
        {title}
      </AppText>
    </View>
  );
}
