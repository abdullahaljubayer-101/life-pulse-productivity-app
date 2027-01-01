import { dayIn, type Day } from "../days.ts";
import { changeDue, changeSteps, nextTodoOf, noDate, withNextIds } from "../due.ts";
import { dayAfterTap, daysWithNewGoal, missingPastDays, requireDayToTick, requireRunning, type SavedDay } from "../habit-days.ts";
import type { HabitTap } from "../habit-rules.ts";
import { requireBudgetMonth, requireEntryDay } from "../money-rules.ts";
import { requireRoomForSharedProject, requireRoomForSharedTodos } from "../group.ts";
import { refused, refusedInput } from "../refused.ts";
import { requireRoomForCategory, requireRoomForEntry, requireRoomForHabit, requireRoomForProject, requireRoomForTodo } from "../room.ts";
import type { Change, ChangeKind, ChangeOf } from "./changes.ts";
import { mayDeleteProject, mayDeleteTodo, putRow, type PlanData } from "./plan-data.ts";
import type { GroupRow, TodoRow } from "./rows.ts";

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

  "project.add": ({ data, id, at }, { name, deadline, groupId }) => {
    if (data.projects.has(id)) return;
    // Somebody who has left the group in the meantime keeps it as a private one.
    const group = data.groups.get(groupId ?? "");
    const count = countOf(data.projects, group);
    if (group) requireRoomForSharedProject(count);
    else requireRoomForProject(count);
    putRow(data, "projects", { id, name, deadline, finishedAt: null, createdAt: at, isSample: false, groupId: group?.id ?? null, sharedBy: group?.myId ?? null });
  },
  "project.change": ({ data, id, at }, { isFinished, ...input }) => {
    const project = data.projects.get(id);
    if (!project) return;
    putRow(data, "projects", { ...project, ...named(input), ...(isFinished !== undefined && { finishedAt: isFinished ? at : null }) });
  },
  "project.remove": ({ data, id, at }, { todos }) => {
    const project = data.projects.get(id);
    if (!project) return;
    if (!mayDeleteProject(data, project)) throw refused("not_allowed", "Only who has shared this project can delete it.");
    if (project.groupId && todos !== "delete") throw refused("not_allowed", "A project of a group is deleted together with its to-dos.");
    data.projects.delete(id);
    for (const todo of data.todos.values()) {
      if (todo.projectId !== id) continue;
      if (todos === "delete" && (project.groupId || todo.createdAt <= at)) removeTodo(data, todo.id);
      else putRow(data, "todos", { ...todo, projectId: null });
    }
  },

  "todo.add": ({ data, id, at }, input) => {
    if (data.todos.has(id)) return;
    const { title, notes, priority, projectId } = input;
    const group = groupOfProject(data, projectId);
    if (group) requireRoomForSharedTodos(countOf(data.todos, group));
    else {
      const all = [...data.todos.values()].filter(({ groupId }) => !groupId);
      requireRoomForTodo({ all: all.length, open: all.filter(({ completedAt }) => completedAt === null).length });
    }
    putRow(data, "todos", {
      id,
      title,
      notes,
      priority,
      categoryId: group ? null : input.categoryId,
      projectId: data.projects.has(projectId ?? "") ? projectId : null,
      ...changeDue(noDate, input),
      steps: changeSteps([], input.steps, idOfNewStep),
      completedAt: null,
      createdAt: at,
      isSample: false,
      changedAt: null,
      followsId: null,
      groupId: group?.id ?? null,
      addedBy: group?.myId ?? null,
      assigneeId: memberOf(group, input.assigneeId ?? null),
      completedBy: null,
    });
  },
  "todo.change": ({ data, id, at }, { title, notes, priority, categoryId, projectId, assigneeId, steps, ...due }) => {
    const todo = data.todos.get(id);
    if (!todo) return;
    const place = projectId === undefined ? { projectId: todo.projectId, groupId: todo.groupId } : placeFor(data, todo, projectId);
    const isNewInGroup = place.groupId !== todo.groupId;
    if (isNewInGroup) requireRoomForSharedTodos(countOf(data.todos, data.groups.get(place.groupId!)));
    // If it repeats, it goes on in the group.
    const before = isNewInGroup && data.todos.get(todo.followsId ?? "");
    if (before) putRow(data, "todos", { ...before, repeat: null });
    const next = isNewInGroup && [...data.todos.values()].find(({ followsId }) => followsId === id);
    if (next) putRow(data, "todos", { ...next, followsId: null });
    putRow(data, "todos", {
      ...todo,
      ...named({ title, notes, priority }),
      ...place,
      ...(categoryId !== undefined && { categoryId }),
      ...(assigneeId !== undefined && { assigneeId: memberOf(data.groups.get(place.groupId ?? ""), assigneeId) }),
      ...(place.groupId && { categoryId: null }),
      ...changeDue(todo, due),
      ...(steps && { steps: changeSteps(todo.steps, steps, idOfNewStep) }),
      ...(isNewInGroup && { addedBy: data.groups.get(place.groupId!)!.myId, followsId: null, ...(todo.completedAt && { repeat: null }) }),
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
      putRow(data, "todos", { ...todo, completedAt: at, completedBy: data.groups.get(todo.groupId ?? "")?.myId ?? null, changedAt: at });
      const next = nextTodoOf(todo, today);
      if (!next) return;
      let follower = { ...todo, ...next, completedAt: null, completedBy: null, createdAt: at, changedAt: null };
      while (data.todos.has(follower.id)) follower = { ...follower, ...withNextIds(follower) };
      putRow(data, "todos", follower);
      return;
    }
    const next = [...data.todos.values()].find(({ followsId }) => followsId === id);
    const isUntouched = next?.changedAt === null && next.completedAt === null;
    if (next && isUntouched) data.todos.delete(next.id);
    // The next one is in use already, and goes on repeating. If this one did too, everything would come twice.
    if (next && !isUntouched) putRow(data, "todos", { ...next, followsId: null });
    putRow(data, "todos", { ...todo, completedAt: null, completedBy: null, changedAt: at, ...(next && !isUntouched && { repeat: null }) });
  },
  "todo.remove": ({ data, id }) => {
    const todo = data.todos.get(id);
    if (todo && !mayDeleteTodo(data, todo)) throw refused("not_allowed", "Only who has added this to-do and the owner of the group can delete it.");
    removeTodo(data, id);
  },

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

// Projects and to-dos of a group. Without one, they belong to the person.

const countOf = (rows: Map<string, { groupId: string | null }>, group: GroupRow | undefined): number =>
  [...rows.values()].filter(({ groupId }) => (groupId ?? null) === (group?.id ?? null)).length;
const groupOfProject = (data: PlanData, projectId: string | null): GroupRow | undefined => data.groups.get(data.projects.get(projectId ?? "")?.groupId ?? "");
const memberOf = (group: GroupRow | undefined, id: string | null): string | null => (group?.members.some((one) => one.id === id) ? id : null);

/** One of a group only goes to another project of the same group. The others would lose it. */
function placeFor(data: PlanData, todo: TodoRow, projectId: string | null): Pick<TodoRow, "projectId" | "groupId"> {
  const project = data.projects.get(projectId ?? "");
  if (todo.groupId && project?.groupId !== todo.groupId) return { projectId: todo.projectId, groupId: todo.groupId };
  return { projectId: project ? projectId : null, groupId: project?.groupId ?? null };
}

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

