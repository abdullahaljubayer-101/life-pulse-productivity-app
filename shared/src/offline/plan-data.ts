import type { Day } from "../days.ts";
import { keyOfRow, rowKinds, type BudgetRow, type CategoryRow, type EntryRow, type HabitDayRow, type HabitRow, type ProjectRow, type RowKind, type Rows, type TodoRow } from "./rows.ts";

/** Everything of one person, in the memory of the phone. A row in here is never changed, a new one takes its place. */
export interface PlanData {
  categories: Map<string, CategoryRow>;
  projects: Map<string, ProjectRow>;
  todos: Map<string, TodoRow>;
  habits: Map<string, HabitRow>;
  /** By the id of the habit, and then by the day. */
  habitDays: Map<string, Map<Day, HabitDayRow>>;
  entries: Map<string, EntryRow>;
  budgets: Map<string, BudgetRow>;
}

export const emptyPlanData = (): PlanData => ({
  categories: new Map(),
  projects: new Map(),
  todos: new Map(),
  habits: new Map(),
  habitDays: new Map(),
  entries: new Map(),
  budgets: new Map(),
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

/** What belonged to it stays, as in the database: the to-dos of a project are then without one. */
export function removeRow(data: PlanData, kind: string, key: string): void {
  if (kind === "habits") data.habitDays.delete(key);
  const table = rowKinds.find((one) => one === kind && one !== "habitDays");
  if (table) data[table].delete(key);
}

/** Every row of every kind, for the file on the phone. */
export function allRowsOf(data: PlanData): { kind: RowKind; key: string; row: Rows[RowKind] }[] {
  return rowKinds.flatMap((kind) => {
    const rows: Rows[RowKind][] = kind === "habitDays" ? [...data.habitDays.values()].flatMap((days) => [...days.values()]) : [...data[kind].values()];
    return rows.map((row) => ({ kind, key: (keyOfRow[kind] as (row: Rows[RowKind]) => string)(row), row }));
  });
}
