import { initialOf, personColor, type Member } from "@life-pulse/shared";
import { View } from "react-native";
import { AppText } from "./app-text.tsx";
import { blockColors } from "./block-colors.ts";

/** The first letter of a member, always in the same colour. The name stands next to it. */
export function PersonMark({ person, members, size = 32 }: { person: { id: string; name: string } | null; members: Member[]; size?: number }) {
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      className={`shrink-0 items-center justify-center rounded-full ${person ? blockColors[personColor(person.id, members)] : "bg-quiet-surface"}`}
      style={{ width: size, height: size }}
    >
      <AppText allowFontScaling={false} weight="semibold" color={person ? "block" : "quiet"} className="" style={{ fontSize: size * 0.42 }}>
        {person ? initialOf(person.name) : "?"}
      </AppText>
    </View>
  );
}
