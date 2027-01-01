import { dayOfHabit, habitDetail, isCounted, isReached, weekOfHabit, type Day, type Habit } from "@life-pulse/shared";
import { useRouter } from "expo-router";
import { Check, Plus } from "lucide-react-native";
import { memo } from "react";
import { Pressable, View } from "react-native";
import { AppText } from "../../components/app-text.tsx";
import { blockColors, textOn } from "../../components/block-colors.ts";
import { Button } from "../../components/button.tsx";
import { Tag } from "../../components/tag.tsx";
import { WeekCircles } from "../../components/week-circles.tsx";
import { useTapHabit, useToday } from "../plans/use-plans.ts";
import { useProfile } from "../session/use-session.ts";

interface HabitCardProps {
  habit: Habit;
  isBest: boolean;
}

/** One habit with its week. The one with the best streak is yellow. A tap draws only the card that has changed. */
export const HabitCard = memo(HabitWithWeek, (before, now) => before.isBest === now.isBest && JSON.stringify(before.habit) === JSON.stringify(now.habit));

function HabitWithWeek({ habit, isBest }: HabitCardProps) {
  const router = useRouter();
  const { demo } = useProfile();
  const today = useToday();
  const { id, name, isSample } = habit;
  const detail = habitDetail(habit, today);
  const color = isBest ? "habits" : "quietSurface";
  return (
    <View className={`gap-4 rounded-block p-5 ${blockColors[color]}`}>
      {/* With very big letters, the button goes below the name. */}
      <View className="flex-row flex-wrap items-start justify-between gap-x-4 gap-y-3">
        <Pressable
          accessibilityRole="link"
          accessibilityLabel={`${name}, ${detail}`}
          onPress={() => router.push(`/habits/${id}`)}
          className="min-h-11 min-w-32 flex-1 active:opacity-70"
        >
          <AppText weight="semibold" color={textOn(color)} className="text-lg">
            {name}
          </AppText>
          <AppText color={textOn(color)} className="text-sm">
            {detail}
          </AppText>
        </Pressable>
        <TodayButton habit={habit} today={today} isOnBlock={isBest} />
      </View>
      <WeekCircles week={weekOfHabit(habit, today)} on={isBest ? "block" : "page"} />
      {isSample && !demo && (
        <View className="self-start">
          <Tag color="projects" title="Sample" />
        </View>
      )}
    </View>
  );
}

function TodayButton({ habit, today, isOnBlock }: { habit: Habit; today: Day; isOnBlock: boolean }) {
  const { id, name } = habit;
  const tap = useTapHabit(id);
  const isDone = isReached(dayOfHabit(habit, today));
  const look = isDone ? (isOnBlock ? "block-primary" : "primary") : isOnBlock ? "block-outline" : "outline";
  if (isCounted(habit)) {
    return (
      <Button title="Add one" label={`Add one, ${name}`} icon={isDone ? Check : Plus} look={look} onPress={() => tap.count(today, 1)} className="px-4" />
    );
  }
  const title = isDone ? "Done today" : "Mark done";
  return (
    <Button
      title={title}
      label={`${title}, ${name}`}
      icon={isDone ? Check : undefined}
      look={look}
      onPress={() => tap.tick(today, !isDone)}
      className="px-4"
    />
  );
}
