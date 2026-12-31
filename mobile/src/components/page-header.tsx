import { useIsFocused, useRouter, type Href } from "expo-router";
import { ChevronLeft } from "lucide-react-native";
import type { ReactNode } from "react";
import { Pressable, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { AppText } from "./app-text.tsx";
import { blockColors, iconOn, textOn, type BlockColor } from "./block-colors.ts";
import { useDarkClock } from "./dark-clock.ts";
import { Icon } from "./icon.tsx";

interface PageHeaderProps {
  title: string;
  color: BlockColor;
  /** For pages that open on top of another one. */
  withBack?: boolean;
  /** Where "Back" goes when there is nothing before this page. */
  backTo?: Href;
  /** One or two sentences about the page. */
  about?: string;
  /** One small button next to the title. */
  action?: ReactNode;
  children?: ReactNode;
}

/**
 * The coloured top of a page. It reaches behind the clock of the phone and stays when the page scrolls.
 * So with very big letters its texts grow less than the page, or they would leave no room to read the rest.
 */
export function PageHeader({ title, color, withBack = false, backTo = "/home", about, action, children }: PageHeaderProps) {
  const { top } = useSafeAreaInsets();
  const isFocused = useIsFocused();
  useDarkClock(isFocused && color !== "quietSurface");

  return (
    <View className={`gap-4 rounded-b-block px-5 pb-5 ${blockColors[color]}`} style={{ paddingTop: top + 20 }}>
      <View className="flex-row items-center gap-1">
        {withBack && <BackButton color={color} to={backTo} />}
        <AppText
          maxFontSizeMultiplier={1.6}
          accessibilityRole="header"
          weight="semibold"
          color={textOn(color)}
          className="shrink text-3xl"
        >
          {title}
        </AppText>
        {action && <View className="ml-auto">{action}</View>}
      </View>
      {about && (
        <AppText maxFontSizeMultiplier={1.6} color={textOn(color)}>
          {about}
        </AppText>
      )}
      {children}
    </View>
  );
}

function BackButton({ color, to }: { color: BlockColor; to: Href }) {
  const router = useRouter();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Back"
      // A link from outside can open this page first. Then there is nothing to go back to.
      onPress={() => (router.canGoBack() ? router.back() : router.replace(to))}
      className="-ml-3 size-11 items-center justify-center active:opacity-70"
    >
      <Icon icon={ChevronLeft} size={28} color={iconOn(color)} />
    </Pressable>
  );
}
