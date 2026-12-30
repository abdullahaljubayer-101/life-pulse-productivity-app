import type { ReactNode } from "react";
import { ScrollView, View } from "react-native";

/** A page with its header on top and content that scrolls below it. */
export function Page({ header, children }: { header: ReactNode; children: ReactNode }) {
  return (
    <View className="flex-1 bg-background">
      {header}
      <ScrollView contentContainerClassName="grow gap-3 p-4 pb-8">{children}</ScrollView>
    </View>
  );
}
