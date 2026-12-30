import { useIsFocused, useRouter } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { ChevronLeft } from "lucide-react-native";
import type { ReactNode } from "react";
import { Pressable, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { AppText } from "./app-text.tsx";
import { blockColors, iconOn, textOn, type BlockColor } from "./block-colors.ts";
import { Icon } from "./icon.tsx";

interface PageHeaderProps {
  title: string;
  color: BlockColor;
  /** For pages that open on top of another one. */
  withBack?: boolean;
  children?: ReactNode;
}

/** The coloured top of a page. It reaches behind the clock of the phone and stays when the page scrolls. */
export function PageHeader({ title, color, withBack = false, children }: PageHeaderProps) {
  const { top } = useSafeAreaInsets();
  const isFocused = useIsFocused();

  return (
    <View className={`gap-4 rounded-b-block px-5 pb-5 ${blockColors[color]}`} style={{ paddingTop: top + 20 }}>
      {/* The clock needs dark letters on a coloured block, also in the dark theme. */}
      {isFocused && <StatusBar style={color === "quietSurface" ? "auto" : "dark"} />}
      <View className="flex-row items-center gap-1">
        {withBack && <BackButton color={color} />}
        <AppText accessibilityRole="header" weight="semibold" color={textOn(color)} className="shrink text-3xl">
          {title}
        </AppText>
      </View>
      {children}
    </View>
  );
}

function BackButton({ color }: { color: BlockColor }) {
  const router = useRouter();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Back"
      // A link from outside can open this page first. Then there is nothing to go back to.
      onPress={() => (router.canGoBack() ? router.back() : router.replace("/home"))}
      className="-ml-3 size-11 items-center justify-center active:opacity-70"
    >
      <Icon icon={ChevronLeft} size={28} color={iconOn(color)} />
    </Pressable>
  );
}
