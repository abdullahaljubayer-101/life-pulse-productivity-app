import type { ReactNode } from "react";
import { View } from "react-native";
import { AppText } from "./app-text.tsx";

/** One part of a page, with its name above it and a line below it. */
export function Part({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View className="gap-3 border-b border-line pt-2 pb-5">
      <AppText accessibilityRole="header" weight="semibold" className="text-xl">
        {title}
      </AppText>
      {children}
    </View>
  );
}
