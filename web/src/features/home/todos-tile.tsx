import { homeTexts, nextText, timeText, todayTodos, type Todo } from "@life-pulse/shared";
import { Check } from "lucide-react";
import { useCalmTodos, useTick } from "../plans/use-plans.ts";
import { useProfile } from "../session/use-session.ts";
import { BigText, HomeTile, TileText } from "./home-tile.tsx";
import { PulseBars } from "./pulse-bars.tsx";

/** A computer has room for this many. */
const mostRows = 6;

export function TodosTile({ todos, className }: { todos: Todo[]; className?: string }) {
  const { timeZone } = useProfile();
  const when = { timeZone, now: new Date() };
  const { open, done, text } = todayTodos(todos, when);
  // Sorted by how they were before the last tap, so nothing jumps away under the finger.
  const calm = todayTodos(useCalmTodos(todos), when);
  const now = new Map(todos.map((todo) => [todo.id, todo]));
  const rows = [...calm.open, ...calm.done].flatMap(({ id }) => now.get(id) ?? []);
  const next = calm.open.flatMap(({ id }) => now.get(id) ?? [])[0];

  return (
    <HomeTile section="todos" name="To-dos today" className={`min-h-56 ${className}`}>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <BigText>{text}</BigText>
        <PulseBars done={done.length} all={done.length + open.length} />
      </div>
      {rows.length === 0 ? <TileText>{homeTexts.noTodos}</TileText> : open.length === 0 && <TileText>{homeTexts.allDone}</TileText>}
      {next && <NextTodo todo={next} />}
      <ul className="mt-2 hidden flex-col lg:flex">
        {rows.slice(0, mostRows).map((todo) => (
          <li key={todo.id} className="flex items-center gap-3 border-t-2 border-on-block/15 py-1.5">
            <TickCircle todo={todo} />
            <span className={`min-w-0 grow font-medium wrap-anywhere ${todo.completedAt ? "line-through" : ""}`}>{todo.title}</span>
            <span className="shrink-0 text-sm">{todo.completedAt ? "Done" : todo.dueTime && timeText(todo.dueTime)}</span>
          </li>
        ))}
      </ul>
      {rows.length > mostRows && <p className="hidden text-sm lg:block">{`And ${rows.length - mostRows} more`}</p>}
    </HomeTile>
  );
}

/** On a phone there is only room for the next one. */
function NextTodo({ todo }: { todo: Todo }) {
  return (
    <div className="mt-auto -mx-2 -mb-2 flex items-center gap-3 rounded-3xl bg-on-block px-4 py-3 text-white lg:hidden">
      <TickCircle todo={todo} isOnDark />
      <span className="flex min-w-0 flex-col">
        <span className={`font-medium wrap-anywhere ${todo.completedAt ? "line-through" : ""}`}>{todo.title}</span>
        <span className="text-sm">{todo.completedAt ? "Done" : nextText(todo)}</span>
      </span>
    </div>
  );
}

function TickCircle({ todo, isOnDark = false }: { todo: Todo; isOnDark?: boolean }) {
  const tick = useTick(todo.id);
  const look = isOnDark
    ? "border-todos peer-checked:bg-todos peer-checked:text-on-block"
    : "border-on-block peer-checked:bg-on-block peer-checked:text-todos";
  return (
    <label className="relative z-1 -m-2 flex size-11 shrink-0 cursor-pointer items-center justify-center">
      <input
        type="checkbox"
        aria-label={todo.title}
        checked={todo.completedAt !== null}
        onChange={(event) => tick.todo(event.target.checked)}
        className="peer sr-only"
      />
      <span className={`flex size-7 items-center justify-center rounded-full border-2 text-transparent outline-offset-2 peer-focus-visible:outline-2 ${look}`}>
        <Check aria-hidden size={16} strokeWidth={3} />
      </span>
    </label>
  );
}
