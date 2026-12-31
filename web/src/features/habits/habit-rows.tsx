import { habitRuleText, type Habit } from "@life-pulse/shared";
import { Link } from "react-router";
import { useHere } from "../plans/use-back.ts";

/** For stopped habits and for the search: each one opens its page. */
export function HabitRows({ habits }: { habits: Habit[] }) {
  const here = useHere();
  return (
    <ul>
      {habits.map((habit) => (
        <li key={habit.id} className="border-b border-line">
          <Link to={`/habits/${habit.id}`} state={here} className="flex min-h-14 flex-col justify-center py-2">
            <span className="font-medium wrap-anywhere">{habit.name}</span>
            <span className="text-sm text-quiet-text">{habit.stoppedAt ? "Stopped" : habitRuleText(habit)}</span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
