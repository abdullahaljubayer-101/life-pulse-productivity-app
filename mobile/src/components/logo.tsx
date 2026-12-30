import { logoBars } from "@life-pulse/shared";
import { View } from "react-native";

/** The logo for a coloured block, so it is always dark. */
export function Logo({ height }: { height: number }) {
  return (
    <View accessible accessibilityRole="image" accessibilityLabel="Life Pulse logo" className="flex-row items-center">
      {logoBars.map((share, place) => (
        <View
          key={place}
          className="rounded-full bg-on-block"
          style={{ height: height * share, width: height * 0.23, marginHorizontal: height * 0.045 }}
        />
      ))}
    </View>
  );
}
