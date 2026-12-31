import { sections, type SectionKey } from "@life-pulse/shared";
import { useRouter, type Href } from "expo-router";
import type { ReactNode } from "react";
import { Pressable, View } from "react-native";
import { AppText } from "../../components/app-text.tsx";
import { blockColors } from "../../components/block-colors.ts";

interface HomeTileProps {
  section: SectionKey;
  name: string;
  /** What a screen reader says after the name, because it reads the whole tile as one link. */
  label: string;
  /** Without it, the tile opens its part of the app. */
  to?: Href;
  /** Next to the name. */
  detail?: string | null;
  className?: string;
  children: ReactNode;
}

/** One block on Home. The whole block is the link. */
export function HomeTile({ section, name, label, to, detail, className = "", children }: HomeTileProps) {
  const router = useRouter();
  return (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel={`${name}, ${label}`}
      onPress={() => (to ? router.push(to) : router.navigate(`/${section}`))}
      className={`gap-2 rounded-block p-5 active:opacity-90 ${blockColors[sections[section].color]} ${className}`}
    >
      <View className="flex-row flex-wrap items-baseline justify-between gap-x-4">
        <AppText weight="medium" color="block" className="shrink text-base">
          {name}
        </AppText>
        {detail && (
          <AppText color="block" className="text-sm">
            {detail}
          </AppText>
        )}
      </View>
      {children}
    </Pressable>
  );
}

/** The number that counts. In half a phone, a long one like a big amount is smaller. */
export function BigText({ children, isWide = false }: { children: string; isWide?: boolean }) {
  const size = isWide ? "text-5xl" : children.length > 12 ? "text-xl" : children.length > 7 ? "text-2xl" : "text-3xl";
  return (
    <AppText maxFontSizeMultiplier={1.6} weight="semibold" color="block" className={size}>
      {children}
    </AppText>
  );
}

export const TileText = ({ children }: { children: string }) => (
  <AppText color="block" className="text-sm">
    {children}
  </AppText>
);
