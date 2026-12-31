import { greetingAt, hourOf, longDate, sections, type SectionKey } from "@life-pulse/shared";
import { useRouter } from "expo-router";
import { Pressable, ScrollView, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { AppText } from "../../../components/app-text.tsx";
import { Avatar } from "../../../components/avatar.tsx";
import { blockColors, iconOn, textOn } from "../../../components/block-colors.ts";
import { Icon } from "../../../components/icon.tsx";
import { sectionIcons } from "../../../components/section-icons.ts";
import { SideBySide } from "../../../components/side-by-side.tsx";
import { TextLink } from "../../../components/text-link.tsx";
import { useProfile } from "../../../features/session/use-session.ts";

export default function HomeScreen() {
  const router = useRouter();
  const { name, photoUrl, timeZone } = useProfile();
  const now = new Date();
  return (
    <SafeAreaView edges={["top"]} className="flex-1 bg-background">
      <ScrollView contentContainerClassName="gap-2.5 p-3.5 pb-8">
        <View className="flex-row items-start gap-4 px-1.5 pt-3 pb-1.5">
          <View className="flex-1">
            <AppText maxFontSizeMultiplier={1.6} accessibilityRole="header" weight="semibold" className="text-3xl">
              {`${greetingAt(hourOf(now, timeZone))}, ${name}`}
            </AppText>
            <AppText color="quiet">{longDate(now, timeZone)}</AppText>
          </View>
          <Pressable
            accessibilityRole="link"
            accessibilityLabel="Settings"
            testID="open-settings"
            onPress={() => router.push("/settings")}
            className="active:opacity-80"
          >
            <Avatar name={name} photoUrl={photoUrl} size={48} />
          </Pressable>
        </View>
        <Tile section="todos" className="min-h-44" />
        <SideBySide>
          <Tile section="habits" className="min-h-36" />
          <Tile section="money" className="min-h-36" />
        </SideBySide>
        <Tile section="groups" className="min-h-24" />
        <Tile section="projects" className="min-h-24" />
        <View className="px-1.5 pt-2">
          <AppText color="quiet">These parts are built one after the other.</AppText>
          <TextLink href="/design" title="Look at the building blocks" />
          <TextLink href="/phone" title="What works on this phone" />
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

function Tile({ section, className }: { section: SectionKey; className: string }) {
  const router = useRouter();
  const { name, color } = sections[section];
  return (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel={name}
      onPress={() => router.navigate(`/${section}`)}
      className={`justify-between gap-4 rounded-block p-5 active:opacity-90 ${blockColors[color]} ${className}`}
    >
      <Icon icon={sectionIcons[section]} size={28} color={iconOn(color)} />
      <AppText weight="semibold" color={textOn(color)} className="text-2xl">
        {name}
      </AppText>
    </Pressable>
  );
}
