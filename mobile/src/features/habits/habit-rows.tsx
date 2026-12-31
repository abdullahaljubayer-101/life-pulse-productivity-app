import { habitRuleText, type Habit } from "@life-pulse/shared";
import { useRouter } from "expo-router";
import { Pressable, View } from "react-native";
import { AppText } from "../../components/app-text.tsx";

/** For stopped habits and for the search: each one opens its page. */
export function HabitRows({ name, habits }: { name: string; habits: Habit[] }) {
  const router = useRouter();
  if (habits.length === 0) return null;
  return (
    <View className="px-1 pb-3">
      <AppText accessibilityRole="header" weight="semibold" className="pb-1 text-xl">
        {name}
      </AppText>
      {habits.map((habit) => {
        const detail = habit.stoppedAt ? "Stopped" : habitRuleText(habit);
        return (
          <Pressable
            key={habit.id}
            accessibilityRole="link"
            accessibilityLabel={`${habit.name}, ${detail}`}
            onPress={() => router.push(`/habits/${habit.id}`)}
            className="min-h-14 justify-center border-b border-line py-2 active:opacity-70"
          >
            <AppText weight="medium">{habit.name}</AppText>
            <AppText color="quiet" className="text-sm">
              {detail}
            </AppText>
          </Pressable>
        );
      })}
    </View>
  );
}
