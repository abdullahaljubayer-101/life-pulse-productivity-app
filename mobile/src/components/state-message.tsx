import type { LucideIcon } from "lucide-react-native";
import type { ReactNode } from "react";
import { View } from "react-native";
import { AppText } from "./app-text.tsx";
import { Icon } from "./icon.tsx";

interface StateMessageProps {
  icon: LucideIcon;
  title: string;
  text: string;
  children?: ReactNode;
}

/** For a page or a part of it that has nothing to show: empty, not built yet, without internet, or with an error. */
export function StateMessage({ icon, title, text, children }: StateMessageProps) {
  return (
    <View className="items-center gap-3 px-4 py-10">
      <View className="size-16 items-center justify-center rounded-full bg-quiet-surface">
        <Icon icon={icon} size={28} />
      </View>
      <AppText accessibilityRole="header" weight="semibold" className="text-center text-xl">
        {title}
      </AppText>
      <AppText color="quiet" className="max-w-sm text-center text-base">
        {text}
      </AppText>
      {children}
    </View>
  );
}
