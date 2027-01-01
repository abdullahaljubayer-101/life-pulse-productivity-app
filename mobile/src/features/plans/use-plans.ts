import { ApiError, newId, type ChangeKind, type Day, type InputOf, type PhoneChats, type PhonePlans, type PlanData, type SyncLoop, type Todo, type Viewer } from "@life-pulse/shared";
import { useQueryClient } from "@tanstack/react-query";
import { useIsFocused } from "expo-router";
import { createContext, use, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { showProblem } from "../../api/quick-changes.ts";
import { phone } from "../offline/phone.ts";

/** The plans of the person who is logged in, as they are on this phone. */
interface OpenPlans {
  plans: PhonePlans;
  chats: PhoneChats;
  loop: SyncLoop;
  viewer: Viewer;
  today: Day;
}
export const PlansContext = createContext<OpenPlans | null>(null);

/** Does not draw anything again after a change. */
export function useOpenPlans(): OpenPlans {
  const open = use(PlansContext);
  if (!open) throw new Error("This page is not in the folder (person)");
  return open;
}
/** What waits for the internet, and what the API did not want. */
export function usePlanState() {
  const { plans } = useOpenPlans();
  return useSyncExternalStore(plans.subscribe, plans.getState);
}
/** What is new in each group, and the last message. */
export function useChats() {
  const { chats } = useOpenPlans();
  return useSyncExternalStore(chats.subscribe, chats.getState);
}
export function useLoopState() {
  const { loop } = useOpenPlans();
  return useSyncExternalStore(loop.subscribe, loop.getState);
}

type Ask<Answer, Values extends unknown[]> = (data: PlanData, viewer: Viewer, ...values: Values) => Answer;
/** In the form that `Answer` shows. */
interface Question<Answer> {
  data: Answer | undefined;
  error: Error | null;
  isFetching: boolean;
  refetch: () => unknown;
}

/**
 * What a page shows, worked out on the phone: everything that the API has said, with the own changes on top that it does
 * not know yet. So it is there at once, also without internet. Only the very first time, the API has to answer first.
 * A question has at most two values, like an id or two days.
 */
export function usePlans<Answer, Values extends (string | number)[]>(ask: Ask<Answer, Values>, ...values: Values): Question<Answer> {
  const { plans, loop, viewer } = useOpenPlans();
  const { data } = useWhileVisible(plans);
  const { isBusy, problem } = useWhileVisible(loop);
  const [first, second] = values;
  const answer = useMemo(() => (data ? ask(data, viewer, ...([first, second] as unknown as Values)) : undefined), [ask, data, viewer, first, second]);
  return { data: answer, error: problem, isFetching: isBusy, refetch: () => loop.quietly() };
}

/** All pages that were open once stay in the memory. Only the one that somebody sees works after each tap. */
function useWhileVisible<State>({ subscribe, getState }: { subscribe: (listener: () => void) => () => void; getState: () => State }): State {
  return useSyncExternalStore(useIsFocused() ? subscribe : hearNothing, getState);
}
const hearNothing = () => () => undefined;

/** The day that it is now for the person. At midnight, everything that uses it is drawn again. */
export const useToday = (): Day => useOpenPlans().today;

/** The same for a single thing. If it is deleted while its page is open, the page keeps what it has shown until somebody leaves. */
export function usePlan<Answer>(what: string, ask: Ask<Answer | null, [id: string]>, id: string): Question<Answer> {
  const { data: now, ...question } = usePlans(ask, id);
  const [last, setLast] = useState(now);
  if (now && now !== last) setLast(now);
  const data = now ?? last ?? undefined;
  if (now === null && !data) return { ...question, data, error: new ApiError("not_found", `This ${what} is not here any more.`), isFetching: false };
  return { ...question, data };
}

/** Changes something on this phone. It shows at once, and the API hears of it a moment later. Fails when a rule says no. */
export const change = <Kind extends ChangeKind>(kind: Kind, rowId: string, input: InputOf<Kind>): Promise<void> =>
  Promise.resolve().then(() => phone.change(kind, rowId, input));

/** Adds something new, and gives its id. */
export async function add<Kind extends Extract<ChangeKind, `${string}.add`>>(kind: Kind, input: InputOf<Kind>): Promise<string> {
  const id = newId();
  await change(kind, id, input);
  return id;
}

/** For a tap in a list, where there is no place for an error. The bar for problems shows it. */
function useTap() {
  const queryClient = useQueryClient();
  return <Kind extends ChangeKind>(kind: Kind, rowId: string, input: InputOf<Kind>) => {
    change(kind, rowId, input).then(
      () => showProblem(queryClient, null),
      (error: Error) => showProblem(queryClient, error.message),
    );
  };
}

/** Ticks a to-do or one of its steps off, or takes the tick back. */
export function useTick(id: string) {
  const tap = useTap();
  return {
    todo: (isDone: boolean) => tap("todo.done", id, { isDone }),
    step: (stepId: string, isDone: boolean) => tap("todo.step", id, { stepId, isDone }),
  };
}

/** Ticks a habit off, or counts one more or one less. Five fast taps are five. */
export function useTapHabit(id: string) {
  const tap = useTap();
  return {
    tick: (day: Day, isDone: boolean) => tap("habit.tick", id, { day, isDone }),
    count: (day: Day, add: 1 | -1) => tap("habit.tap", id, { day, add }),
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
