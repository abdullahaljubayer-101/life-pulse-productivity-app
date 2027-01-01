import {
  addDays, categoriesAnswer, dayIn, emptyPlanData, entryAnswer, firstDayToTick, habitAnswer, hasToWait, missingWithout, playChange, projectAnswer, putRow,
  rowKinds, todoAnswer, type ApiError, type Change, type ChangeResult, type PlanData, type SyncAnswer, type SyncQuestion, type Viewer,
} from "@life-pulse/shared";
import { myId, type fakePlans } from "../../../shared/tests/fake-plans.ts";

type Plans = ReturnType<typeof fakePlans>;

const timeZone = "Asia/Dhaka";

/** The plans of a test, in the form in which the API sends them to a phone. */
function rowsOf({ groups, todos, projects, habits, entries, budgets, currency, categories, moneyCategories }: Plans): PlanData {
  const data = emptyPlanData();
  for (const { group } of groups) data.groups.set(group.id, { ...group, myId, others: [] });
  const firstDay = firstDayToTick(dayIn(timeZone, new Date()));
  for (const { id, name } of categories) putRow(data, "categories", { id, name, kind: "todo" });
  for (const one of moneyCategories) putRow(data, "categories", one);
  for (const { id, name, deadline, finishedAt, createdAt, isSample, group, sharedBy } of projects) {
    putRow(data, "projects", { id, name, deadline, finishedAt, createdAt, isSample, groupId: group?.id ?? null, sharedBy: sharedBy?.id ?? null });
  }
  for (const { category, project, group, assignee, completedBy, canDelete, ...todo } of todos) {
    const people = { groupId: group?.id ?? null, addedBy: group && canDelete ? myId : null, assigneeId: assignee?.id ?? null, completedBy: completedBy?.id ?? null };
    putRow(data, "todos", { ...todo, categoryId: category?.id ?? null, projectId: project?.id ?? null, changedAt: null, followsId: null, ...people });
  }
  for (const { days, streakBefore, longestStreak, ...habit } of habits) {
    putRow(data, "habits", { ...habit, round: 1 });
    const done = (day: string) => putRow(data, "habitDays", { habitId: habit.id, day, count: habit.goal, goal: habit.goal, round: 1 });
    for (let before = 1; before <= longestStreak; before += 1) done(addDays(firstDay, -200 - before));
    for (let before = 1; before <= streakBefore; before += 1) done(addDays(firstDay, -before));
    for (const { isEarlier, ...day } of days) putRow(data, "habitDays", { habitId: habit.id, ...day, round: isEarlier ? 0 : 1 });
  }
  for (const { category, ...entry } of entries) putRow(data, "entries", { ...entry, categoryId: category?.id ?? null });
  for (const [month, amount] of Object.entries(budgets)) putRow(data, "budgets", { month, amount, currency, isSample: false });
  return data;
}

/** Writes back what the changes of the phone have made, so a test can look at the plans. */
function keep(plans: Plans, data: PlanData): void {
  const viewer: Viewer = { timeZone, currency: plans.currency, now: new Date() };
  const all = <Answer>(ids: Iterable<string>, answer: (id: string) => Answer | null) => [...ids].map((id) => answer(id)!);
  plans.projects = all(data.projects.keys(), (id) => projectAnswer(data, viewer, id)?.project ?? null);
  plans.todos = all(data.todos.keys(), (id) => todoAnswer(data, viewer, id)?.todos[0] ?? null);
  plans.habits = all(data.habits.keys(), (id) => habitAnswer(data, viewer, id)?.habits[0] ?? null).map((habit) => ({ ...habit, longestStreak: 0, streakBefore: 0 }));
  plans.entries = all(data.entries.keys(), (id) => entryAnswer(data, viewer, id));
  plans.budgets = Object.fromEntries([...data.budgets.values()].map(({ month, amount }) => [month, amount]));
  const { categories, money } = categoriesAnswer(data);
  [plans.categories, plans.moneyCategories] = [categories, money];
}

/**
 * Answers `POST /sync` like the API: it does the changes with the real rules, and gives everything back. The numbers of
 * the changes are in `known`, so nothing counts twice. With `refuse`, a test can say no to a change.
 */
export function answerSync(plans: Plans, known: Set<string>, refuse: (change: Change) => ApiError | null, { changes }: SyncQuestion): SyncAnswer {
  const data = rowsOf(plans);
  const results: ChangeResult[] = [];
  const missing = new Set<string>();
  for (const change of changes as unknown as Change[]) {
    if (hasToWait(missing, change)) continue;
    try {
      const error = refuse(change);
      if (error) throw error;
      if (!known.has(change.id)) playChange(data, change);
      known.add(change.id);
      results.push({ id: change.id, result: "saved" });
    } catch (error) {
      const { code, message } = error as ApiError;
      for (const id of missingWithout(change)) missing.add(id);
      results.push({ id: change.id, result: "refused", code, message });
    }
  }
  if (results.length > 0) keep(plans, data);
  const ofList = (groupId: string | null) => ({
    projects: [...data.projects.values()].filter((row) => row.groupId === groupId),
    todos: [...data.todos.values()].filter((row) => row.groupId === groupId),
  });
  const rows = Object.fromEntries(
    rowKinds.map((kind) => [kind, kind === "habitDays" ? [...data.habitDays.values()].flatMap((days) => [...days.values()]) : [...data[kind].values()]]),
  );
  // Every answer has everything, so nothing in it has to be compared with what the phone knows.
  const groups = [...data.groups.values()].map((row) => ({ id: row.id, row, version: JSON.stringify(row), isWhole: true, rows: ofList(row.id), deleted: [], cursor: "1" }));
  return {
    now: new Date().toISOString(),
    results,
    isWhole: true,
    rows: { ...(rows as SyncAnswer["rows"]), ...ofList(null) },
    deleted: [],
    cursor: "1",
    groups,
    hasMore: false,
  };
}
