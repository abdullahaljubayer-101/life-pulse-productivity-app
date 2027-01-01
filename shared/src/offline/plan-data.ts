import type { Day } from "../days.ts";
import { mayDeleteSharedProject, mayDeleteSharedTodo, mayStopSharing } from "../group.ts";
import { groupOfRow, keyOfRow, rowKinds, sharedKinds, type BudgetRow, type CategoryRow, type EntryRow, type GroupRow, type HabitDayRow, type HabitRow, type ProjectRow, type RowKind, type Rows, type TodoRow } from "./rows.ts";

/** Everything of one person and of all own groups, in the memory of the phone. A row in here is never changed, a new one takes its place. */
export interface PlanData {
  categories: Map<string, CategoryRow>;
  projects: Map<string, ProjectRow>;
  todos: Map<string, TodoRow>;
  habits: Map<string, HabitRow>;
  /** By the id of the habit, and then by the day. */
  habitDays: Map<string, Map<Day, HabitDayRow>>;
  entries: Map<string, EntryRow>;
  budgets: Map<string, BudgetRow>;
  groups: Map<string, GroupRow>;
}

export const emptyPlanData = (): PlanData => ({
  categories: new Map(),
  projects: new Map(),
  todos: new Map(),
  habits: new Map(),
  habitDays: new Map(),
  entries: new Map(),
  budgets: new Map(),
  groups: new Map(),
});

/** Changes in the copy do not touch the first one. */
export const copyOfPlanData = (data: PlanData): PlanData => ({
  categories: new Map(data.categories),
  projects: new Map(data.projects),
  todos: new Map(data.todos),
  habits: new Map(data.habits),
  habitDays: new Map([...data.habitDays].map(([id, days]) => [id, new Map(days)])),
  entries: new Map(data.entries),
  budgets: new Map(data.budgets),
  groups: new Map(data.groups),
});

export function putRow<Kind extends RowKind>(data: PlanData, kind: Kind, row: Rows[Kind]): void {
  if (kind === "habitDays") {
    const day = row as HabitDayRow;
    const days = data.habitDays.get(day.habitId) ?? new Map<Day, HabitDayRow>();
    data.habitDays.set(day.habitId, days.set(day.day, day));
    return;
  }
  (data[kind] as Map<string, Rows[Kind]>).set(keyOfRow[kind](row), row);
}

/**
 * What belonged to it stays, as in the database: the to-dos of a project are then without one. A project that goes to
 * another group or back to a person is gone in one list and new in the other, so only a row of this list is removed.
 */
export function removeRow(data: PlanData, kind: string, key: string, groupId: string | null = null): void {
  if (kind === "habits") data.habitDays.delete(key);
  const table = rowKinds.find((one) => one === kind && one !== "habitDays");
  if (table && groupOfRow(data[table].get(key)) === groupId) data[table].delete(key);
}

/** Everything of one list: the one of the person, or the one of a group. */
export function removeList(data: PlanData, groupId: string | null): void {
  if (groupId === null) {
    for (const kind of rowKinds) if (kind !== "projects" && kind !== "todos") data[kind].clear();
  }
  for (const kind of sharedKinds) for (const [key, row] of data[kind]) if (groupOfRow(row) === groupId) data[kind].delete(key);
}

// What the person may do with something that is shared. The API has the same rules.

const viewerIn = ({ myId, isOwner }: GroupRow) => ({ personId: myId, isGroupOwner: isOwner });
export const mayDeleteTodo = ({ groups }: PlanData, todo: Pick<TodoRow, "groupId" | "addedBy">): boolean => {
  const group = groups.get(todo.groupId ?? "");
  return !group || mayDeleteSharedTodo(todo, viewerIn(group));
};
export const mayDeleteProject = ({ groups }: PlanData, project: Pick<ProjectRow, "groupId" | "sharedBy">): boolean => {
  const group = groups.get(project.groupId ?? "");
  return !group || mayDeleteSharedProject(project, viewerIn(group));
};
export const mayStopSharingProject = ({ groups }: PlanData, project: Pick<ProjectRow, "groupId" | "sharedBy">): boolean => {
  const group = groups.get(project.groupId ?? "");
  return group !== undefined && mayStopSharing(project, viewerIn(group));
};
/** The to-dos of a group that somebody else should do are only on the page of their project. */
export const isMine = ({ groups }: PlanData, { groupId, assigneeId }: Pick<TodoRow, "groupId" | "assigneeId">): boolean =>
  !groupId || (assigneeId !== null && assigneeId === groups.get(groupId)?.myId);
