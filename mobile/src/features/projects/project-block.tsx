import { dayIn, daysLeftText, type Project } from "@life-pulse/shared";
import { useRouter } from "expo-router";
import { Pressable, View } from "react-native";
import { AppText } from "../../components/app-text.tsx";
import { blockColors, textOn } from "../../components/block-colors.ts";
import { Dots } from "../../components/dots.tsx";
import { useProfile } from "../session/use-session.ts";

/** One project in a list. On the page of its group, the name of the group is not said again. */
export function ProjectBlock({ project, isInGroup = false }: { project: Project; isInGroup?: boolean }) {
  const { id, name, deadline, finishedAt, doneCount, todoCount, isSample, group } = project;
  const router = useRouter();
  const { timeZone, demo } = useProfile();
  const isFinished = finishedAt !== null;
  const color = isFinished ? "quietSurface" : "projects";
  const facts = [
    !isInGroup && group?.name,
    isFinished ? "Finished" : deadline && daysLeftText(deadline, dayIn(timeZone, new Date())),
    isSample && !demo && "Sample",
  ].filter(Boolean);
  return (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel={[name, `${doneCount} of ${todoCount} done`, ...facts].join(", ")}
      onPress={() => router.push(`/projects/${id}`)}
      className={`gap-2 rounded-block p-5 active:opacity-90 ${blockColors[color]}`}
    >
      <View className="flex-row flex-wrap items-center justify-between gap-x-4">
        <AppText weight="semibold" color={textOn(color)} className="shrink text-lg">
          {name}
        </AppText>
        <AppText color={textOn(color)} className="shrink text-sm">
          {facts.join(", ")}
        </AppText>
      </View>
      <AppText maxFontSizeMultiplier={1.6} weight="semibold" color={textOn(color)} className="text-4xl">
        {`${doneCount}/${todoCount}`}
      </AppText>
      {!isFinished && todoCount > 0 && <Dots done={doneCount} all={todoCount} />}
    </Pressable>
  );
}
