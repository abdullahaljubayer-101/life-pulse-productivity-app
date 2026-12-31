import { habitSchema, newTapId, todoSchema, withPending, type Day, type HabitTap, type Todo, type TodoTick } from "@life-pulse/shared";
import { useQuery, useQueryClient, type UseQueryOptions } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";
import { sendToApi } from "../../api/client.ts";
import { usePendingChanges, useQuickChange } from "../../api/quick-changes.ts";
import { keepHabit, keepTodo, plansKey } from "./plans.ts";

/** An answer with to-dos or habits, and on top of it every tick and tap that is still on its way to the API. */
export function usePlans<Data extends object>(question: UseQueryOptions<Data, Error, Data, string[]>) {
  const { data, error, isFetching, refetch } = useQuery(question);
  const ticks = usePendingChanges<TodoTick>("todo");
  const taps = usePendingChanges<HabitTap>("habit");
  const shown = useMemo(() => data && withPending(data, { ticks, taps }), [data, ticks, taps]);
  return { data: shown, error, isFetching, refetch };
}

/** Ticks a to-do or one of its steps off, or takes the tick back. It shows at once. */
export function useTick(id: string) {
  const queryClient = useQueryClient();
  const tick = useQuickChange({
    kind: "todo",
    id,
    send: (change: TodoTick) =>
      "stepId" in change
        ? sendToApi("PATCH", `/todos/${id}/steps/${change.stepId}`, todoSchema, { isDone: change.isDone })
        : sendToApi(change.isDone ? "PUT" : "DELETE", `/todos/${id}/done`, todoSchema),
    keep: (saved) => keepTodo(queryClient, saved),
    reads: [plansKey],
    // One that repeats comes again, and the numbers of its project change.
    readAgain: true,
  });
  return {
    todo: (isDone: boolean) => tick.mutate({ isDone, at: new Date().toISOString() }),
    step: (stepId: string, isDone: boolean) => tick.mutate({ stepId, isDone }),
  };
}

/** Ticks a habit off, or counts one more or one less. It shows at once, and five fast taps are five. */
export function useTapHabit(id: string) {
  const queryClient = useQueryClient();
  const tap = useQuickChange({
    kind: "habit",
    id,
    send: ({ day, ...change }: HabitTap) =>
      "add" in change
        ? sendToApi("POST", `/habits/${id}/days/${day}/taps`, habitSchema, change)
        : sendToApi("PUT", `/habits/${id}/days/${day}`, habitSchema, change),
    keep: (saved) => keepHabit(queryClient, saved),
    reads: [plansKey],
    // The calendar shows the done days, and the samples count the changed ones.
    readAgain: true,
  });
  return {
    tick: (day: Day, isDone: boolean) => tap.mutate({ day, isDone }),
    count: (day: Day, add: 1 | -1) => tap.mutate({ day, tapId: newTapId(), add }),
  };
}

const quietTime = 1200;

/**
 * The to-dos as they were before somebody started to tick them off. A list is sorted by these, so nothing jumps away
 * under the finger. A moment after the last tap, it catches up.
 */
export function useCalmTodos(todos: Todo[]): Todo[] {
  const [calm, setCalm] = useState(todos);
  useEffect(() => {
    const timer = setTimeout(() => setCalm(todos), quietTime);
    return () => clearTimeout(timer);
  }, [todos]);
  return calm;
}
