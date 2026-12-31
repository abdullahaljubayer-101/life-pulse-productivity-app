import type { StoredCategory } from "../../ports/category-repository.ts";
import type { EmailCode } from "../../ports/email-code-repository.ts";
import type { StoredFile } from "../../ports/file-repository.ts";
import type { StoredHabit, StoredHabitDay } from "../../ports/habit-repository.ts";
import type { StoredBudget, StoredEntry } from "../../ports/money-repository.ts";
import type { StoredProject } from "../../ports/project-repository.ts";
import type { Session } from "../../ports/session-repository.ts";
import type { StoredTodo } from "../../ports/todo-repository.ts";
import type { User } from "../../ports/user-repository.ts";
import type { Visit } from "../../ports/visit-repository.ts";

/** Everything that the in-memory database knows. Only plain data, so that it can be copied for a transaction. */
export interface Store {
  users: Map<string, User>;
  sessions: Map<string, Session>;
  emailCodes: Map<string, EmailCode>;
  visits: Map<string, Visit>;
  files: Map<string, StoredFile>;
  /** Keys of files that have to go, with the earliest time for it. */
  filesToRemove: Map<string, Date>;
  rateLimits: Map<string, { hits: number; expiresAt: Date }>;
  taskRuns: Map<string, { finishedAt: Date | null }>;
  categories: Map<string, StoredCategory>;
  projects: Map<string, StoredProject>;
  todos: Map<string, StoredTodo>;
  habits: Map<string, StoredHabit>;
  /** By the id of the habit and the day. */
  habitDays: Map<string, StoredHabitDay & { habitId: string }>;
  entries: Map<string, StoredEntry>;
  /** By the id of the person, the currency and the month. */
  budgets: Map<string, StoredBudget>;
}

export const emptyStore = (): Store => ({
  users: new Map(),
  sessions: new Map(),
  emailCodes: new Map(),
  visits: new Map(),
  files: new Map(),
  filesToRemove: new Map(),
  rateLimits: new Map(),
  taskRuns: new Map(),
  categories: new Map(),
  projects: new Map(),
  todos: new Map(),
  habits: new Map(),
  habitDays: new Map(),
  entries: new Map(),
  budgets: new Map(),
});

/** Runs one step on the store, after all steps before it. */
export type RunStep = <T>(step: (store: Store) => T) => Promise<T>;

/** What "on conflict do nothing" does in Postgres. Says whether all of them were new. */
export function addNew<Row extends { id: string }>(table: Map<string, Row>, rows: Row[]): boolean {
  const added = rows.filter(({ id }) => !table.has(id));
  for (const row of added) table.set(row.id, structuredClone(row));
  return added.length === rows.length;
}

/** What a foreign key with "on delete cascade" does in Postgres. */
export function removeUser(store: Store, id: string): void {
  store.users.delete(id);
  for (const [key, session] of store.sessions) if (session.userId === id) store.sessions.delete(key);
  for (const [key, file] of store.files) {
    if (file.ownerId !== id) continue;
    store.files.delete(key);
    store.filesToRemove.set(file.storageKey, new Date());
  }
  for (const [key, { habitId }] of store.habitDays) if (store.habits.get(habitId)?.ownerId === id) store.habitDays.delete(key);
  for (const table of [store.categories, store.projects, store.todos, store.habits, store.entries, store.budgets]) removeOwned(table, id);
}

function removeOwned(table: Map<string, { ownerId: string }>, ownerId: string): void {
  for (const [key, row] of table) if (row.ownerId === ownerId) table.delete(key);
}
