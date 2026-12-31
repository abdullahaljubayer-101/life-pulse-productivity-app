import { countText, dayIn, dayOfHabit, habitDetail, isCounted, isReached, weekOfHabit, type Habit } from "@life-pulse/shared";
import { Check, Plus } from "lucide-react";
import { Link } from "react-router";
import { blockColors } from "../../components/block-colors.ts";
import { Button } from "../../components/button.tsx";
import { Tag } from "../../components/tag.tsx";
import { WeekCircles } from "../../components/week-circles.tsx";
import { useTapHabit } from "../plans/use-plans.ts";
import { useProfile } from "../session/use-session.ts";

/** One habit with its week. The one with the best streak is yellow. */
export function HabitCard({ habit, isBest }: { habit: Habit; isBest: boolean }) {
  const { timeZone, demo } = useProfile();
  const { id, name, unit, isSample } = habit;
  const today = dayIn(timeZone, new Date());
  return (
    <article className={`flex min-w-0 grow flex-col justify-between gap-4 rounded-block p-5 ${blockColors[isBest ? "habits" : "quietSurface"]}`}>
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-3">
        <Link to={`/habits/${id}`} className="flex min-h-touch min-w-0 grow basis-32 flex-col">
          <h2 className="text-lg font-semibold wrap-anywhere">{name}</h2>
          <span className="text-sm">{habitDetail(habit, today)}</span>
        </Link>
        <TodayButton habit={habit} today={today} isOnBlock={isBest} />
      </div>
      <WeekCircles week={weekOfHabit(habit, today)} />
      {isCounted(habit) && (
        <p role="status" className="sr-only">
          {countText(dayOfHabit(habit, today), unit)}
        </p>
      )}
      {isSample && !demo && (
        <span className="self-start">
          <Tag color="projects">Sample</Tag>
        </span>
      )}
    </article>
  );
}

function TodayButton({ habit, today, isOnBlock }: { habit: Habit; today: string; isOnBlock: boolean }) {
  const { id, name } = habit;
  const tap = useTapHabit(id);
  const isDone = isReached(dayOfHabit(habit, today));
  const look = isDone ? (isOnBlock ? "block-primary" : "primary") : isOnBlock ? "block-outline" : "outline";
  if (isCounted(habit)) {
    return (
      <Button look={look} className="shrink-0 px-4" aria-label={`Add one, ${name}`} onClick={() => tap.count(today, 1)}>
        {isDone ? <Check aria-hidden size={18} /> : <Plus aria-hidden size={18} />}
        Add one
      </Button>
    );
  }
  const text = isDone ? "Done today" : "Mark done";
  return (
    <Button look={look} className="shrink-0 px-4" aria-pressed={isDone} aria-label={`${text}, ${name}`} onClick={() => tap.tick(today, !isDone)}>
      {isDone && <Check aria-hidden size={18} />}
      {text}
    </Button>
  );
}
