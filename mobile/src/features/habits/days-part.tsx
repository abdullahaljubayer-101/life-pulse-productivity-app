import { countText, dayOfHabit, daysToTick, isCounted, isReached, shortDayText, type Day, type Habit } from "@life-pulse/shared";
import { Minus, Plus } from "lucide-react-native";
import { View } from "react-native";
import { AppText } from "../../components/app-text.tsx";
import { Part } from "../../components/part.tsx";
import { RoundButton } from "../../components/round-button.tsx";
import { RoundCheck } from "../../components/round-check.tsx";
import { useTapHabit } from "../plans/use-plans.ts";

/** Today and the days before it that can still be corrected. */
export function DaysPart({ habit, today }: { habit: Habit; today: Day }) {
  const tap = useTapHabit(habit.id);
  return (
    <Part title="The last days">
      <View className="-mt-3">
        {daysToTick(today).map((day) => {
          const name = shortDayText(day, today);
          const one = dayOfHabit(habit, day);
          // A day keeps the goal that it had, so it can be counted in a habit that is only ticked off now.
          if (!isCounted(one)) return <RoundCheck key={day} label={name} checked={isReached(one)} onChange={(isDone) => tap.tick(day, isDone)} />;
          return (
            <View key={day} className="flex-row flex-wrap items-center gap-x-4 gap-y-2 border-b border-line py-2">
              <View accessible accessibilityLiveRegion="polite" className="min-w-24 flex-1">
                <AppText weight="medium">{name}</AppText>
                <AppText color="quiet" className="text-sm">
                  {`${countText(one, habit.unit)}${isReached(one) ? ", done" : ""}`}
                </AppText>
              </View>
              <View className="flex-row gap-2">
                <RoundButton icon={Minus} label={`One less, ${name}`} disabled={one.count === 0} onPress={() => tap.count(day, -1)} />
                <RoundButton icon={Plus} label={`One more, ${name}`} onPress={() => tap.count(day, 1)} />
              </View>
            </View>
          );
        })}
      </View>
    </Part>
  );
}
