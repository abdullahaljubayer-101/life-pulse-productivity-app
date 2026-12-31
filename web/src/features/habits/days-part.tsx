import { countText, dayOfHabit, daysToTick, isCounted, isReached, shortDayText, type Day, type Habit } from "@life-pulse/shared";
import { Minus, Plus } from "lucide-react";
import { Button } from "../../components/button.tsx";
import { Part } from "../../components/part.tsx";
import { RoundCheck } from "../../components/round-check.tsx";
import { useTapHabit } from "../plans/use-plans.ts";

/** Today and the days before it that can still be corrected. */
export function DaysPart({ habit, today }: { habit: Habit; today: Day }) {
  const tap = useTapHabit(habit.id);
  return (
    <Part title="The last days">
      <ul className="-mt-3">
        {daysToTick(today).map((day) => {
          const name = shortDayText(day, today);
          const one = dayOfHabit(habit, day);
          return (
            <li key={day}>
              {/* A day keeps the goal that it had, so it can be counted in a habit that is only ticked off now. */}
              {isCounted(one) ? (
                <div role="group" aria-label={name} className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-line py-2">
                  <span className="flex min-w-0 grow basis-24 flex-col">
                    <span className="font-medium">{name}</span>
                    <span role="status" className="text-sm text-quiet-text">
                      {countText(one, habit.unit)}
                      {isReached(one) && ", done"}
                    </span>
                  </span>
                  <span className="flex gap-2">
                    <Button look="outline" className="px-3" aria-label="One less" disabled={one.count === 0} onClick={() => tap.count(day, -1)}>
                      <Minus aria-hidden size={18} />
                    </Button>
                    <Button look="outline" className="px-3" aria-label="One more" onClick={() => tap.count(day, 1)}>
                      <Plus aria-hidden size={18} />
                    </Button>
                  </span>
                </div>
              ) : (
                <RoundCheck label={name} checked={isReached(one)} onChange={(isDone) => tap.tick(day, isDone)} />
              )}
            </li>
          );
        })}
      </ul>
    </Part>
  );
}
