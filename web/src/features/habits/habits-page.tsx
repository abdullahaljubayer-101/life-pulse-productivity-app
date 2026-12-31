import { bestHabit, dayIn, habitTexts, sections, type Habit } from "@life-pulse/shared";
import { Flame, Plus } from "lucide-react";
import { usePageTitle } from "../../app/use-page-title.ts";
import { Answer } from "../../components/answer.tsx";
import { ButtonLink } from "../../components/button.tsx";
import { DayTabs } from "../../components/day-tabs.tsx";
import { PageHeader } from "../../components/page-header.tsx";
import { SearchLink } from "../../components/search-link.tsx";
import { StateMessage } from "../../components/state-message.tsx";
import { habitsQuery } from "../plans/plans.ts";
import { usePlans } from "../plans/use-plans.ts";
import { useProfile } from "../session/use-session.ts";
import { HabitCard } from "./habit-card.tsx";
import { HabitRows } from "./habit-rows.tsx";

export function HabitsPage() {
  const { name, color } = sections.habits;
  usePageTitle(name);
  return (
    <>
      <PageHeader title={name} color={color} action={<SearchLink />}>
        <DayTabs />
      </PageHeader>
      <ButtonLink to="/habits/new" className="mx-1 self-start">
        <Plus aria-hidden size={20} />
        Add a habit
      </ButtonLink>
      <Answer question={usePlans(habitsQuery)}>{({ habits }) => <Lists habits={habits} />}</Answer>
    </>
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
      {running.length === 0 ? (
        <StateMessage icon={Flame} title="No running habit" text={habitTexts.noneRunning} />
      ) : (
        <ul className="grid gap-2.5 lg:grid-cols-2">
          {running.map((habit) => (
            <li key={habit.id} className="flex min-w-0">
              <HabitCard habit={habit} isBest={habit.id === best?.id} />
            </li>
          ))}
        </ul>
      )}
      {stopped.length > 0 && (
        <section className="px-1">
          <h2 className="pb-1 text-xl font-semibold">Stopped</h2>
          <HabitRows habits={stopped} />
        </section>
      )}
    </>
  );
}

