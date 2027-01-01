import { dayIn, isLate, todoDetail, type Day, type Todo } from "@life-pulse/shared";
import { Check } from "lucide-react";
import { Link } from "react-router";
import { Tag } from "../../components/tag.tsx";
import { useHere } from "../plans/use-back.ts";
import { useTick } from "../plans/use-plans.ts";
import { useProfile } from "../session/use-session.ts";

interface TodoRowProps {
  todo: Todo;
  /** The day that the list is about. The line below the title then leaves it out. */
  day?: Day;
  isInProject?: boolean;
}

/** One line of a list: the circle ticks it off, and the title opens it. */
export function TodoRow({ todo, day, isInProject }: TodoRowProps) {
  const { timeZone, demo, id: myId } = useProfile();
  const here = useHere();
  const tick = useTick(todo.id);
  const { id, title, completedAt, steps, priority, isSample } = todo;
  const isDone = completedAt !== null;
  const today = dayIn(timeZone, new Date());
  const detail = todoDetail(todo, { today, day, isInProject, myId });

  return (
    <li className="border-b border-line py-1.5">
      <div className="flex items-start gap-2">
        <label className="-ml-2 flex size-11 shrink-0 cursor-pointer items-center justify-center">
          <input
            type="checkbox"
            aria-label={title}
            checked={isDone}
            onChange={(event) => tick.todo(event.target.checked)}
            className="peer sr-only"
          />
          <span className="flex size-7 items-center justify-center rounded-full border-2 border-text text-transparent outline-offset-2 peer-checked:bg-text peer-checked:text-background peer-focus-visible:outline-2">
            <Check aria-hidden size={16} strokeWidth={3} />
          </span>
        </label>
        {/* With very big letters, the tags go below the title. */}
        <div className="flex min-w-0 grow flex-wrap items-center gap-x-2">
          <Link to={`/todos/${id}`} state={here} className="flex min-h-11 min-w-0 grow basis-40 flex-col justify-center py-1">
            <span className={`font-medium wrap-anywhere ${isDone ? "text-quiet-text line-through" : ""}`}>{title}</span>
            {detail && (
              <span className={`text-sm wrap-anywhere ${isLate(todo, today) ? "font-medium text-error" : "text-quiet-text"}`}>{detail}</span>
            )}
          </Link>
          {priority === "high" && !isDone && <Tag color="habits">High</Tag>}
          {/* The bar of the demo says already that nothing in it is real. */}
          {isSample && !demo && <Tag color="quietSurface">Sample</Tag>}
        </div>
      </div>
      {!isDone && steps.length > 0 && (
        <ul aria-label={`Steps of ${title}`} className="pb-1 pl-11">
          {steps.map((step) => (
            <li key={step.id}>
              <label className="flex min-h-11 cursor-pointer items-center gap-3">
                <input
                  type="checkbox"
                  checked={step.isDone}
                  onChange={(event) => tick.step(step.id, event.target.checked)}
                  className="peer sr-only"
                />
                <span className="flex size-5.5 shrink-0 items-center justify-center rounded-md border-2 border-text text-transparent outline-offset-2 peer-checked:border-todos peer-checked:bg-todos peer-checked:text-on-block peer-focus-visible:outline-2">
                  <Check aria-hidden size={14} strokeWidth={3} />
                </span>
                <span className="min-w-0 wrap-anywhere">{step.title}</span>
              </label>
            </li>
          ))}
        </ul>
      )}
    </li>
  );
}
