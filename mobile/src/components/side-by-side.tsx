import { Children, type ReactNode } from "react";
import { useWindowDimensions, View } from "react-native";

/** Blocks next to each other. With very big letters a word would not fit into half a phone, so then each has its own line. */
export function SideBySide({ children }: { children: ReactNode }) {
  const { fontScale } = useWindowDimensions();
  const hasBigText = fontScale > 1.4;
  return (
    <View className={hasBigText ? "gap-2.5" : "flex-row gap-2.5"}>
      {Children.map(children, (child) => (
        <View className={hasBigText ? "" : "flex-1"}>{child}</View>
      ))}
    </View>
  );
}
