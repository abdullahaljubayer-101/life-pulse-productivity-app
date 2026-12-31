import { greetingAt, homeTexts, hourOf, longDate, sections, type Home } from "@life-pulse/shared";
import { useRouter } from "expo-router";
import { Pressable, ScrollView, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Answer } from "../../../components/answer.tsx";
import { AppText } from "../../../components/app-text.tsx";
import { SideBySide } from "../../../components/side-by-side.tsx";
import { HabitTile } from "../../../features/home/habit-tile.tsx";
import { HomeTile, TileText } from "../../../features/home/home-tile.tsx";
import { MoneyTile } from "../../../features/home/money-tile.tsx";
import { ProjectTile } from "../../../features/home/project-tile.tsx";
import { TodosTile } from "../../../features/home/todos-tile.tsx";
import { homeQuery } from "../../../features/plans/plans.ts";
import { usePlans } from "../../../features/plans/use-plans.ts";
import { MyAvatar } from "../../../features/session/my-avatar.tsx";
import { useProfile } from "../../../features/session/use-session.ts";

export default function HomeScreen() {
  const router = useRouter();
  const { name, timeZone } = useProfile();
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
            <MyAvatar size={48} />
          </Pressable>
        </View>
        <Answer question={usePlans(homeQuery)}>{(home) => <Tiles home={home} />}</Answer>
      </ScrollView>
    </SafeAreaView>
  );
}

function Tiles({ home: { todos, habits, money, project } }: { home: Home }) {
  return (
    <>
      <TodosTile todos={todos} />
      <SideBySide>
        <HabitTile habits={habits} />
        <MoneyTile money={money} />
      </SideBySide>
      <HomeTile section="groups" name={sections.groups.name} label={homeTexts.notBuilt}>
        <TileText>{homeTexts.notBuilt}</TileText>
      </HomeTile>
      <ProjectTile project={project} />
    </>
  );
}
