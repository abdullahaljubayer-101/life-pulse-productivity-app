import type { ReactNode } from "react";
import { ScrollView, View } from "react-native";
import { AboveKeyboard } from "./above-keyboard.tsx";

/** A page with its header on top and content that scrolls below it. */
export function Page({ header, children }: { header: ReactNode; children: ReactNode }) {
  return (
    <View className="flex-1 bg-background">
      {header}
      <AboveKeyboard>
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerClassName="grow gap-3 p-4 pb-8">
          {children}
        </ScrollView>
      </AboveKeyboard>
    </View>
  );
}
