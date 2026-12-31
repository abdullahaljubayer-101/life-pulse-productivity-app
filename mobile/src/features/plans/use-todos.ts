import { todoSchema, withTicks, type Todo, type TodoTick } from "@life-pulse/shared";
import { useQuery, useQueryClient, type UseQueryOptions } from "@tanstack/react-query";
import { useIsFocused } from "expo-router";
import { useEffect, useMemo, useRef, useState } from "react";
import { sendToApi } from "../../api/client.ts";
import { usePendingChanges, useQuickChange } from "../../api/quick-changes.ts";
import { keepTodo, plansKey } from "./plans.ts";

/** An answer with to-dos, and on top of it every tick that is still on its way to the API. */
export function useTodos<Data extends { todos: Todo[] }>(question: UseQueryOptions<Data, Error, Data, string[]>) {
  const { data, error, isFetching, refetch } = useQuery(question);
  const ticks = usePendingChanges<TodoTick>("todo");
  const shown = useMemo(() => data && { ...data, todos: withTicks(data.todos, ticks) }, [data, ticks]);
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

const quietTime = 1200;

/**
 * The to-dos as they were before somebody started to tick them off. A list is sorted by these, so nothing jumps away
 * under the finger. A moment after the last tap, it catches up. After another page it does so at once, because somebody
 * who has just added a to-do looks for it.
 */
export function useCalmTodos(todos: Todo[]): Todo[] {
  const [calm, setCalm] = useState(todos);
  const isFocused = useIsFocused();
  const wasAway = useRef(false);
  useEffect(() => {
    if (!isFocused) {
      wasAway.current = true;
      return;
    }
    const catchUp = () => {
      wasAway.current = false;
      setCalm(todos);
    };
    const timer = setTimeout(catchUp, wasAway.current ? 0 : quietTime);
    return () => clearTimeout(timer);
  }, [todos, isFocused]);
  return calm;
}
