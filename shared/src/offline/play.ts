import { dayIn, type Day } from "../days.ts";
import { changeDue, changeSteps, nextTodoOf, noDate, withNextIds } from "../due.ts";
import { dayAfterTap, daysWithNewGoal, missingPastDays, requireDayToTick, requireRunning, type SavedDay } from "../habit-days.ts";
import type { HabitTap } from "../habit-rules.ts";
import { requireBudgetMonth, requireEntryDay } from "../money-rules.ts";
import { refusedInput } from "../refused.ts";
import { requireRoomForCategory, requireRoomForEntry, requireRoomForHabit, requireRoomForProject, requireRoomForTodo } from "../room.ts";
import type { Change, ChangeKind, ChangeOf } from "./changes.ts";
import { putRow, type PlanData } from "./plan-data.ts";

/** What a change is about, and when it was made. */
interface Moment {
  data: PlanData;
  id: string;
  at: string;
  /** The day that it was then for the person. */
  today: Day;
}
type Players = { [Kind in ChangeKind]: (moment: Moment, input: ChangeOf<Kind>["input"]) => void };

/**
 * Makes a change in the memory of the phone, with the same rules as the API. Throws when a rule says no, and has then
 * changed nothing. A change of something that is not here any more does nothing, because deleting wins.
 */
export function playChange(data: PlanData, change: Change): void {
  const { kind, rowId, at, timeZone, input } = change;
  const play = players[kind] as (moment: Moment, input: Change["input"]) => void;
  play({ data, id: rowId, at, today: dayIn(timeZone, new Date(at)) }, input);
}

/** Puts a waiting list on top of what the API has said. One that does not fit any more is left out, and the API says why. */
export function playAll(data: PlanData, changes: Change[]): void {
  for (const change of changes) {
    try {
      playChange(data, change);
    } catch {
      // The API refuses it in the same way.
    }
  }
}

const players: Players = {
  "category.add": ({ data, id }, { name, kind }) => {
    if (data.categories.has(id)) return;
    const all = [...data.categories.values()];
    const isForTodos = kind === "todo";
    requireRoomForCategory(all.filter((one) => (one.kind === "todo") === isForTodos).length, isForTodos);
    requireFreeName(data, id, kind, name);
    putRow(data, "categories", { id, kind, name });
  },
  "category.rename": ({ data, id }, { name }) => {
    const category = data.categories.get(id);
    if (!category) return;
    requireFreeName(data, id, category.kind, name);
    putRow(data, "categories", { ...category, name });
  },
  "category.remove": ({ data, id }) => {
    if (!data.categories.delete(id)) return;
    for (const todo of data.todos.values()) if (todo.categoryId === id) putRow(data, "todos", { ...todo, categoryId: null });
    for (const entry of data.entries.values()) if (entry.categoryId === id) putRow(data, "entries", { ...entry, categoryId: null });
  },

  "project.add": ({ data, id, at }, { name, deadline }) => {
    if (data.projects.has(id)) return;
    requireRoomForProject(data.projects.size);
    putRow(data, "projects", { id, name, deadline, finishedAt: null, createdAt: at, isSample: false });
  },
  "project.change": ({ data, id, at }, { isFinished, ...input }) => {
    const project = data.projects.get(id);
    if (!project) return;
    putRow(data, "projects", { ...project, ...named(input), ...(isFinished !== undefined && { finishedAt: isFinished ? at : null }) });
  },
  "project.remove": ({ data, id, at }, { todos }) => {
    if (!data.projects.delete(id)) return;
    for (const todo of data.todos.values()) {
      if (todo.projectId !== id) continue;
      if (todos === "delete" && todo.createdAt <= at) removeTodo(data, todo.id);
      else putRow(data, "todos", { ...todo, projectId: null });
    }
  },

  "todo.add": ({ data, id, at }, input) => {
    if (data.todos.has(id)) return;
    const all = [...data.todos.values()];
    requireRoomForTodo({ all: all.length, open: all.filter(({ completedAt }) => completedAt === null).length });
    const { title, notes, priority, categoryId, projectId } = input;
    putRow(data, "todos", {
      id,
      title,
      notes,
      priority,
      categoryId,
      projectId,
      ...changeDue(noDate, input),
      steps: changeSteps([], input.steps, idOfNewStep),
      completedAt: null,
      createdAt: at,
      isSample: false,
      changedAt: null,
      followsId: null,
    });
  },
  "todo.change": ({ data, id, at }, { title, notes, priority, categoryId, projectId, steps, ...due }) => {
    const todo = data.todos.get(id);
    if (!todo) return;
    putRow(data, "todos", {
      ...todo,
      ...named({ title, notes, priority, categoryId, projectId }),
      ...changeDue(todo, due),
      ...(steps && { steps: changeSteps(todo.steps, steps, idOfNewStep) }),
      changedAt: at,
    });
  },
  "todo.step": ({ data, id, at }, { stepId, isDone }) => {
    const todo = data.todos.get(id);
    if (!todo?.steps.some((step) => step.id === stepId)) return;
    putRow(data, "todos", { ...todo, steps: todo.steps.map((step) => (step.id === stepId ? { ...step, isDone } : step)), changedAt: at });
  },
  "todo.done": ({ data, id, at, today }, { isDone }) => {
    const todo = data.todos.get(id);
    if (!todo || (todo.completedAt !== null) === isDone) return;
    if (isDone) {
      putRow(data, "todos", { ...todo, completedAt: at, changedAt: at });
      const next = nextTodoOf(todo, today);
      if (!next) return;
      let follower = { ...todo, ...next, completedAt: null, createdAt: at, changedAt: null };
      while (data.todos.has(follower.id)) follower = { ...follower, ...withNextIds(follower) };
      putRow(data, "todos", follower);
      return;
    }
    const next = [...data.todos.values()].find(({ followsId }) => followsId === id);
    const isUntouched = next?.changedAt === null && next.completedAt === null;
    if (next && isUntouched) data.todos.delete(next.id);
    // The next one is in use already, and goes on repeating. If this one did too, everything would come twice.
    if (next && !isUntouched) putRow(data, "todos", { ...next, followsId: null });
    putRow(data, "todos", { ...todo, completedAt: null, changedAt: at, ...(next && !isUntouched && { repeat: null }) });
  },
  "todo.remove": ({ data, id }) => removeTodo(data, id),

  "habit.add": ({ data, id, at }, input) => {
    if (data.habits.has(id)) return;
    requireRoomForHabit(data.habits.size);
    putRow(data, "habits", { id, ...input, round: 1, stoppedAt: null, createdAt: at, isSample: false });
  },
  "habit.change": ({ data, id, at, today }, { isStopped, ...input }) => {
    const habit = data.habits.get(id);
    if (!habit) return;
    const saved = [...(data.habitDays.get(id)?.values() ?? [])];
    const save = (days: SavedDay[]) => days.forEach((day) => putRow(data, "habitDays", { ...day, habitId: id }));
    const hasNewGoal = input.goal !== undefined && input.goal !== habit.goal;
    const startsAgain = isStopped === false && habit.stoppedAt !== null;
    if (hasNewGoal || startsAgain) save(missingPastDays(habit, saved, today));
    if (hasNewGoal) save(daysWithNewGoal(saved, today, input.goal!));
    putRow(data, "habits", {
      ...habit,
      ...named(input),
      // A new round is a new streak. The old days stay, and the longest streak too.
      ...(startsAgain && { stoppedAt: null, round: habit.round + 1 }),
      ...(isStopped && habit.stoppedAt === null && { stoppedAt: at }),
    });
  },
  "habit.tick": (moment, { day, isDone }) => tap(moment, { day, isDone }),
  "habit.tap": (moment, { day, add }) => tap(moment, { day, add, tapId: "" }),
  "habit.remove": ({ data, id }) => {
    data.habits.delete(id);
    data.habitDays.delete(id);
  },

  "entry.add": ({ data, id, at, today }, input) => {
    if (data.entries.has(id)) return;
    requireRoomForEntry(data.entries.size);
    requireEntryDay(input.day, today);
    putRow(data, "entries", { id, ...input, createdAt: at, isSample: false });
  },
  "entry.change": ({ data, id, today }, input) => {
    const entry = data.entries.get(id);
    if (!entry) return;
    // An entry keeps its day when only something else changes, also when the time zone is another one now.
    if (input.day !== undefined && input.day !== entry.day) requireEntryDay(input.day, today);
    // Spending and income have categories of their own.
    const losesCategory = input.kind !== undefined && input.kind !== entry.kind && input.categoryId === undefined;
    putRow(data, "entries", { ...entry, ...named(input), ...(losesCategory && { categoryId: null }) });
  },
  "entry.remove": ({ data, id }) => {
    data.entries.delete(id);
  },
  "budget.set": ({ data, today }, { month, amount, currency }) => {
    requireBudgetMonth(month, today);
    putRow(data, "budgets", { month, amount, currency, isSample: false });
  },
};

/** The one that came after it goes on alone. */
function removeTodo(data: PlanData, id: string): void {
  data.todos.delete(id);
  for (const todo of data.todos.values()) if (todo.followsId === id) putRow(data, "todos", { ...todo, followsId: null });
}

function tap({ data, id, at, today }: Moment, change: HabitTap): void {
  const habit = data.habits.get(id);
  if (!habit) return;
  requireDayToTick(change.day, today);
  requireRunning(habit.stoppedAt, at);
  putRow(data, "habitDays", { ...dayAfterTap(habit, data.habitDays.get(id)?.get(change.day), change, today), habitId: id });
}

/** Without the parts that a change does not name. With `undefined`, they would hide what is there. */
const named = <Parts extends object>(parts: Parts) =>
  Object.fromEntries(Object.entries(parts).filter(([, value]) => value !== undefined)) as { [Name in keyof Parts]: Exclude<Parts[Name], undefined> };

/** The phone gives each new step an id, so it can be ticked off before the API knows it. */
function idOfNewStep(wanted: string | undefined): string {
  if (!wanted) throw new Error("A step without an id cannot be found again");
  return wanted;
}

function requireFreeName({ categories }: PlanData, id: string, kind: string, name: string): void {
  const isTaken = [...categories.values()].some((one) => one.id !== id && one.kind === kind && one.name.toLowerCase() === name.toLowerCase());
  if (isTaken) throw nameIsTaken();
}
export const nameIsTaken = () => refusedInput("name", "You have a category with this name already.");

