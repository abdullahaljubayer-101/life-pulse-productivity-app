import { dayIn, momentOf, placeOfDay, type Day } from "../days.ts";
import { daysToShow, firstDayToTick } from "../habit-days.ts";
import type { Group } from "../group.ts";
import { isReached } from "../habit-rules.ts";
import type { Habit } from "../habit.ts";
import { monthAfter, monthOf } from "../money-rules.ts";
import type { Entry, MoneyMonth, MoneyOverview, Month } from "../money.ts";
import type { Calendar, Found, Home } from "../overview.ts";
import type { Currency } from "../preferences.ts";
import { projectOrder } from "../todo-lists.ts";
import type { Categories, Project, Todo } from "../todo.ts";
import { isMine, mayDeleteProject, mayDeleteTodo, mayStopSharingProject, type PlanData } from "./plan-data.ts";
import type { EntryRow, GroupRow, HabitDayRow, HabitRow, ProjectRow, TodoRow } from "./rows.ts";

// The answers to everything that a page asks, worked out on the phone. Each one is the same as the answer of the API to
// the same question, and a test of the API compares them. Each one of a single thing is `null` when it is not here.

/** Whose things these are, and when it is. */
export interface Viewer {
  timeZone: string;
  currency: Currency;
  now: Date;
}

const named = <Row extends { id: string; name: string }>(rows: Map<string, Row>, id: string | null) => {
  const row = id === null ? undefined : rows.get(id);
  return row ? { id: row.id, name: row.name } : null;
};
const compare = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);
const oldestFirst = (a: { createdAt: string; id: string }, b: { createdAt: string; id: string }) => compare(a.createdAt, b.createdAt) || compare(a.id, b.id);

/** Somebody in a group, also after leaving it. */
function personIn(group: GroupRow | undefined, id: string | null): { id: string; name: string } | null {
  const person = id === null ? undefined : (group?.members.find((one) => one.id === id) ?? group?.others.find((one) => one.id === id));
  return person ? { id: person.id, name: person.name } : null;
}

/** A row never changes, so the same one gives the same to-do. Then a page knows that it has nothing to draw again. */
const madeBefore = new WeakMap<TodoRow, { todo: Todo; group: GroupRow | undefined }>();
function toTodo(data: PlanData, row: TodoRow): Todo {
  const before = madeBefore.get(row);
  const group = data.groups.get(row.groupId ?? "");
  const isSame =
    before?.group === group && before?.todo.category?.name === nameOf(data.categories, row.categoryId) && before?.todo.project?.name === nameOf(data.projects, row.projectId);
  if (before && isSame) return before.todo;
  const todo = newTodo(data, row);
  madeBefore.set(row, { todo, group });
  return todo;
}
const nameOf = (rows: Map<string, { name: string }>, id: string | null) => (id === null ? undefined : rows.get(id)?.name);
const newTodo = (data: PlanData, todo: TodoRow): Todo => ({
  id: todo.id,
  title: todo.title,
  notes: todo.notes,
  dueDay: todo.dueDay,
  dueTime: todo.dueTime,
  priority: todo.priority,
  category: named(data.categories, todo.categoryId),
  project: named(data.projects, todo.projectId),
  repeat: todo.repeat,
  reminderMinutes: todo.reminderMinutes,
  steps: todo.steps,
  completedAt: todo.completedAt,
  createdAt: todo.createdAt,
  isSample: todo.isSample,
  group: named(data.groups, todo.groupId),
  assignee: personIn(data.groups.get(todo.groupId ?? ""), todo.assigneeId),
  completedBy: personIn(data.groups.get(todo.groupId ?? ""), todo.completedBy),
  canDelete: mayDeleteTodo(data, todo),
});
const todosOf = (data: PlanData, isWanted: (todo: TodoRow) => boolean): Todo[] => [...data.todos.values()].filter(isWanted).map((todo) => toTodo(data, todo));
const isCurrent = ({ timeZone, now }: Viewer) => {
  const start = momentOf(dayIn(timeZone, now), "00:00", timeZone).toISOString();
  return ({ completedAt }: TodoRow) => completedAt === null || completedAt >= start;
};

/** All open ones that the person should do, and those that were finished today. */
export const todosAnswer = (data: PlanData, viewer: Viewer): { todos: Todo[] } => {
  const isOfToday = isCurrent(viewer);
  return { todos: todosOf(data, (todo) => isMine(data, todo) && isOfToday(todo)) };
};
/** As a list with one to-do, because every answer with to-dos has the same form. */
export function todoAnswer(data: PlanData, _viewer: Viewer, id: string): { todos: Todo[] } | null {
  const todo = data.todos.get(id);
  return todo ? { todos: [toTodo(data, todo)] } : null;
}

/** What the API says about a group, without what only the phone needs. */
const toGroup = ({ id, name, isOwner, isSample, members }: GroupRow): Group => ({ id, name, isOwner, isSample, members });
export const groupsAnswer = (data: PlanData): { groups: Group[] } => ({ groups: [...data.groups.values()].map(toGroup) });
export function groupAnswer(data: PlanData, _viewer: Viewer, id: string): { group: Group; projects: Project[] } | null {
  const group = data.groups.get(id);
  return group ? { group: toGroup(group), projects: projectsOf(data, ({ groupId }) => groupId === id) } : null;
}

const toProject = (data: PlanData, { groupId, sharedBy, ...project }: ProjectRow): Project => ({
  ...project,
  todoCount: 0,
  doneCount: 0,
  group: named(data.groups, groupId),
  sharedBy: personIn(data.groups.get(groupId ?? ""), sharedBy),
  canDelete: mayDeleteProject(data, { groupId, sharedBy }),
  canStopSharing: mayStopSharingProject(data, { groupId, sharedBy }),
});
function projectsOf(data: PlanData, isWanted: (project: ProjectRow) => boolean = () => true): Project[] {
  const { projects, todos } = data;
  const answer = new Map([...projects.values()].filter(isWanted).map((project) => [project.id, toProject(data, project)]));
  // Once through all to-dos for all projects together, because this runs after each tap.
  for (const { projectId, completedAt } of todos.values()) {
    const project = projectId !== null && answer.get(projectId);
    if (!project) continue;
    project.todoCount += 1;
    if (completedAt !== null) project.doneCount += 1;
  }
  return [...answer.values()];
}
export const projectsAnswer = (data: PlanData): { projects: Project[] } => ({ projects: projectsOf(data) });
export function projectAnswer(data: PlanData, _viewer: Viewer, id: string): { project: Project; todos: Todo[] } | null {
  const [project] = projectsOf(data, (one) => one.id === id);
  return project ? { project, todos: todosOf(data, ({ projectId }) => projectId === id) } : null;
}

export function categoriesAnswer({ categories }: PlanData): Categories {
  const answer: Categories = { categories: [], money: [] };
  for (const { id, name, kind } of [...categories.values()].sort(byName)) {
    if (kind === "todo") answer.categories.push({ id, name });
    else answer.money.push({ id, name, kind });
  }
  return answer;
}
const alphabet = new Intl.Collator("en", { sensitivity: "base", numeric: true });
/** The order of the lists of categories. Spending and income can have the same name. */
export const byName = (a: { id: string; name: string }, b: { id: string; name: string }): number => alphabet.compare(a.name, b.name) || compare(a.id, b.id);

const daysOf = ({ habitDays }: PlanData, id: string): HabitDayRow[] => [...(habitDays.get(id)?.values() ?? [])].sort((a, b) => compare(a.day, b.day));

/** The longest row of done days in each round, and the one of this round that ends right before `since`. */
function streaksOf(days: HabitDayRow[], round: number, since: Day): { longestStreak: number; streakBefore: number } {
  let longestStreak = 0;
  // Where the row of each round ends so far. The days come in their order, so nothing has to be looked up.
  const ends = new Map<number, { place: number; length: number }>();
  let streakBefore = 0;
  const last = placeOfDay(since) - 1;
  for (const one of days) {
    if (!isReached(one)) continue;
    const place = placeOfDay(one.day);
    const before = ends.get(one.round);
    const length = before?.place === place - 1 ? before.length + 1 : 1;
    ends.set(one.round, { place, length });
    longestStreak = Math.max(longestStreak, length);
    if (place === last && one.round === round) streakBefore = length;
  }
  return { longestStreak, streakBefore };
}

function toHabit(data: PlanData, { round, ...habit }: HabitRow, today: Day): Habit {
  const days = daysOf(data, habit.id);
  return { ...habit, days: daysToShow({ goal: habit.goal, round }, days, today), ...streaksOf(days, round, firstDayToTick(today)) };
}
const habitsOf = (data: PlanData, { timeZone, now }: Viewer, isWanted: (habit: HabitRow) => boolean = () => true): Habit[] => {
  const today = dayIn(timeZone, now);
  return [...data.habits.values()].filter(isWanted).sort(oldestFirst).map((habit) => toHabit(data, habit, today));
};
export const habitsAnswer = (data: PlanData, viewer: Viewer): { habits: Habit[] } => ({ habits: habitsOf(data, viewer) });
/** As a list with one habit, like `todoAnswer`. */
export function habitAnswer(data: PlanData, { timeZone, now }: Viewer, id: string): { habits: Habit[] } | null {
  const habit = data.habits.get(id);
  return habit ? { habits: [toHabit(data, habit, dayIn(timeZone, now))] } : null;
}

const toEntry = ({ categories }: PlanData, { categoryId, ...entry }: EntryRow): Entry => ({ ...entry, category: named(categories, categoryId) });
const entriesOf = (data: PlanData, isWanted: (entry: EntryRow) => boolean): Entry[] => [...data.entries.values()].filter(isWanted).map((entry) => toEntry(data, entry));
export function entryAnswer(data: PlanData, _viewer: Viewer, id: string): Entry | null {
  const entry = data.entries.get(id);
  return entry ? toEntry(data, entry) : null;
}

const sumOf = (entries: Entry[], kind: Entry["kind"]): number => entries.reduce((sum, one) => (one.kind === kind ? sum + one.amount : sum), 0);

/** The budget that counts in this month: its own, or the last one before it. */
const budgetOf = ({ budgets }: PlanData, currency: Currency, month: Month) =>
  [...budgets.values()].filter((one) => one.currency === currency && one.month <= month).sort((a, b) => compare(b.month, a.month))[0];

function spentByCategory(entries: Entry[]): MoneyOverview["byCategory"] {
  const sums = new Map<string, MoneyOverview["byCategory"][number]>();
  for (const { kind, category, amount } of entries) {
    if (kind !== "spending") continue;
    const key = category?.id ?? "";
    sums.set(key, { category, spent: (sums.get(key)?.spent ?? 0) + amount });
  }
  return [...sums.values()].sort((a, b) => b.spent - a.spent || compare(a.category?.name ?? "", b.category?.name ?? ""));
}

function overviewOf(data: PlanData, currency: Currency, month: Month, entries: Entry[]): MoneyOverview {
  return {
    month,
    currency,
    spent: sumOf(entries, "spending"),
    income: sumOf(entries, "income"),
    budget: budgetOf(data, currency, month)?.amount ?? null,
    byCategory: spentByCategory(entries),
  };
}

/** With this one, the chart shows half a year. */
export const monthsBefore = 5;

export function moneyAnswer(data: PlanData, { currency }: Viewer, month: Month): MoneyMonth {
  const first = monthAfter(month, -monthsBefore);
  const inChart = entriesOf(data, (one) => one.currency === currency && monthOf(one.day) >= first && monthOf(one.day) <= month);
  const entries = inChart.filter((one) => monthOf(one.day) === month);
  const currencies = new Set([...data.entries.values()].map((one) => one.currency));
  return {
    ...overviewOf(data, currency, month, entries),
    entries,
    months: Array.from({ length: monthsBefore + 1 }, (_, place) => {
      const one = monthAfter(first, place);
      const ofMonth = inChart.filter(({ day }) => monthOf(day) === one);
      return { month: one, spent: sumOf(ofMonth, "spending"), income: sumOf(ofMonth, "income") };
    }),
    otherCurrencies: [...currencies].filter((one) => one !== currency).sort(compare),
    hasSamples: entries.some(({ isSample }) => isSample) || (budgetOf(data, currency, month)?.isSample ?? false),
  };
}

export function homeAnswer(data: PlanData, viewer: Viewer): Home {
  const { currency, timeZone, now } = viewer;
  const today = dayIn(timeZone, now);
  const month = monthOf(today);
  const isOfToday = isCurrent(viewer);
  const [next] = projectsOf(data).sort(projectOrder);
  return {
    todos: todosOf(data, (todo) => isMine(data, todo) && isOfToday(todo) && (todo.completedAt !== null || (todo.dueDay !== null && todo.dueDay <= today))),
    habits: habitsOf(data, viewer, ({ stoppedAt }) => stoppedAt === null),
    money: overviewOf(data, currency, month, entriesOf(data, (one) => one.currency === currency && monthOf(one.day) === month)),
    project: next && next.finishedAt === null ? next : null,
  };
}

export function calendarAnswer(data: PlanData, _viewer: Viewer, from: Day, to: Day): Calendar {
  const isInside = (day: Day | null) => day !== null && day >= from && day <= to;
  return {
    todos: todosOf(data, (todo) => {
      const { dueDay, repeat, completedAt } = todo;
      return dueDay !== null && dueDay <= to && (dueDay >= from || (repeat !== null && completedAt === null)) && isMine(data, todo);
    }),
    projects: projectsOf(data, ({ deadline }) => isInside(deadline)),
    habitDays: [...data.habits.values()].sort(oldestFirst).map(({ id, name, reminderTime, stoppedAt }) => ({
      id,
      name,
      reminderTime,
      isStopped: stoppedAt !== null,
      days: daysOf(data, id).filter(({ day, count }) => isInside(day) && count > 0).map(({ day, count, goal }) => ({ day, count, goal })),
    })),
    entries: entriesOf(data, ({ day }) => isInside(day)),
  };
}

/** Of each kind. Somebody who gets more writes another letter. */
export const mostFound = 20;

export function searchAnswer(data: PlanData, viewer: Viewer, text: string): Found {
  const has = (...texts: (string | undefined)[]) => texts.some((one) => one?.toLowerCase().includes(text.toLowerCase()));
  const newestFirst = (a: { createdAt: string }, b: { createdAt: string }) => compare(b.createdAt, a.createdAt);
  const todos = todosOf(data, ({ title, notes, steps }) => has(title, notes, ...steps.map((step) => step.title)));
  const entries = entriesOf(data, ({ note, categoryId }) => has(note, named(data.categories, categoryId)?.name));
  return {
    todos: todos.sort((a, b) => Number(a.completedAt !== null) - Number(b.completedAt !== null) || newestFirst(a, b)).slice(0, mostFound),
    projects: projectsOf(data, ({ name }) => has(name)).sort(newestFirst).slice(0, mostFound),
    habits: habitsOf(data, viewer, ({ name }) => has(name)).sort((a, b) => Number(a.stoppedAt !== null) - Number(b.stoppedAt !== null) || newestFirst(a, b)).slice(0, mostFound),
    entries: entries.sort((a, b) => compare(b.day, a.day) || newestFirst(a, b)).slice(0, mostFound),
    groups: groupsAnswer(data).groups.filter(({ name }) => has(name)).slice(0, mostFound),
  };
}

