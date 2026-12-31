import { bestHabit, dayIn, habitTexts, sections, type Habit } from "@life-pulse/shared";
import { useRouter } from "expo-router";
import { Flame, Plus } from "lucide-react-native";
import { Answer } from "../../../components/answer.tsx";
import { Button } from "../../../components/button.tsx";
import { DayTabs } from "../../../components/day-tabs.tsx";
import { HeaderSearch } from "../../../components/header-search.tsx";
import { PageHeader } from "../../../components/page-header.tsx";
import { Page } from "../../../components/page.tsx";
import { StateMessage } from "../../../components/state-message.tsx";
import { HabitCard } from "../../../features/habits/habit-card.tsx";
import { HabitRows } from "../../../features/habits/habit-rows.tsx";
import { habitsQuery } from "../../../features/plans/plans.ts";
import { usePlans } from "../../../features/plans/use-plans.ts";
import { useProfile } from "../../../features/session/use-session.ts";

export default function HabitsScreen() {
  const router = useRouter();
  const { name, color } = sections.habits;
  const header = (
    <PageHeader title={name} color={color} action={<HeaderSearch />}>
      <DayTabs on="block" />
    </PageHeader>
  );
  return (
    <Page header={header}>
      <Button title="Add a habit" icon={Plus} role="link" onPress={() => router.push("/habits/new")} className="mx-1 self-start" />
      <Answer question={usePlans(habitsQuery)}>{({ habits }) => <Lists habits={habits} />}</Answer>
    </Page>
  );
}

function Lists({ habits }: { habits: Habit[] }) {
  const { timeZone } = useProfile();
  const running = habits.filter(({ stoppedAt }) => stoppedAt === null);
  const stopped = habits.filter(({ stoppedAt }) => stoppedAt !== null);
  const best = bestHabit(habits, dayIn(timeZone, new Date()));
  if (habits.length === 0) return <StateMessage icon={Flame} title="No habits yet" text={habitTexts.noHabits} />;
  return (
    <>
      {running.length === 0 && <StateMessage icon={Flame} title="No running habit" text={habitTexts.noneRunning} />}
      {running.map((habit) => (
        <HabitCard key={habit.id} habit={habit} isBest={habit.id === best?.id} />
      ))}
      <HabitRows name="Stopped" habits={stopped} />
    </>
  );
}
