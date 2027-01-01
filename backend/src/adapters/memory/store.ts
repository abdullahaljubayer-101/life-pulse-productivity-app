import { keyOfRow, type ReactionEmoji, type RowKind } from "@life-pulse/shared";
import type { StoredCategory } from "../../ports/category-repository.ts";
import type { EmailCode } from "../../ports/email-code-repository.ts";
import type { StoredFile } from "../../ports/file-repository.ts";
import type { Invite, StoredGroup, StoredMember } from "../../ports/group-repository.ts";
import type { StoredHabit, StoredHabitDay } from "../../ports/habit-repository.ts";
import type { NewStoredMessage } from "../../ports/message-repository.ts";
import type { StoredBudget, StoredEntry } from "../../ports/money-repository.ts";
import type { StoredProject } from "../../ports/project-repository.ts";
import type { Session } from "../../ports/session-repository.ts";
import type { StoredTodo } from "../../ports/todo-repository.ts";
import type { User } from "../../ports/user-repository.ts";
import type { Changed } from "../../ports/sync-repository.ts";
import type { Visit } from "../../ports/visit-repository.ts";

/** Everything that the in-memory database knows. Only plain data, so that it can be copied for a transaction. */
export interface Store {
  users: Map<string, User>;
  lockedUsers: Set<string>;
  sessions: Map<string, Session>;
  emailCodes: Map<string, EmailCode>;
  visits: Map<string, Visit>;
  groups: Map<string, StoredGroup>;
  /** By the id of the group and of the person. */
  groupMembers: Map<string, StoredMember>;
  groupRemovals: Map<string, { groupId: string; userId: string; removedAt: Date }>;
  /** By the id of the group. */
  groupInvites: Map<string, Invite>;
  messages: Map<string, NewStoredMessage & { number: number; change: number; editedAt: Date | null; deletedAt: Date | null }>;
  /** In the order in which they came. */
  reactions: { messageId: string; userId: string; emoji: ReactionEmoji }[];
  blocks: { userId: string; blockedId: string; createdAt: Date }[];
  /** The ids of the person and of the message. */
  reports: Set<string>;
  /** By the id of the group. */
  messageCounters: Map<string, { number: number; change: number }>;
  /** By the id of the group and of the person. */
  reads: Map<string, number>;
  /** When somebody had a chat on the screen, by the same. */
  seen: Map<string, Date>;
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
  /** By the id of the person. */
  counters: Map<string, { version: number; prunedVersion: number }>;
  /** The version of each row, and how it looked then. By the id of the person, the kind and the key. */
  versions: Map<string, { ownerId: string; kind: RowKind; key: string; version: number; text: string }>;
  /** What is gone, by the same. */
  deletions: Map<string, { ownerId: string; kind: RowKind; key: string; version: number; deletedAt: Date }>;
  /** By the id of the person and of the change. */
  changes: Map<string, Date>;
}

export const emptyStore = (): Store => ({
  users: new Map(),
  lockedUsers: new Set(),
  sessions: new Map(),
  emailCodes: new Map(),
  visits: new Map(),
  groups: new Map(),
  groupMembers: new Map(),
  groupRemovals: new Map(),
  groupInvites: new Map(),
  messages: new Map(),
  reactions: [],
  blocks: [],
  reports: new Set(),
  messageCounters: new Map(),
  reads: new Map(),
  seen: new Map(),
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
  counters: new Map(),
  versions: new Map(),
  deletions: new Map(),
  changes: new Map(),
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
  store.lockedUsers.delete(id);
  for (const [key, session] of store.sessions) if (session.userId === id) store.sessions.delete(key);
  removeFilesOf(store, id);
  for (const [key, { habitId }] of store.habitDays) if (store.habits.get(habitId)?.ownerId === id) store.habitDays.delete(key);
  removeEverythingOf(store, id);
  for (const key of store.changes.keys()) if (key.startsWith(id)) store.changes.delete(key);

  for (const table of [store.groupMembers, store.groupRemovals]) for (const [key, { userId }] of table) if (userId === id) table.delete(key);
  for (const table of [store.reads, store.seen]) for (const key of table.keys()) if (key.endsWith(id)) table.delete(key);
  store.reactions = store.reactions.filter(({ userId }) => userId !== id);
  store.blocks = store.blocks.filter(({ userId, blockedId }) => userId !== id && blockedId !== id);
  for (const message of store.messages.values()) {
    if (message.authorId === id) message.authorId = null;
    if (message.personId === id) message.personId = null;
  }
  for (const project of store.projects.values()) if (project.sharedBy === id) project.sharedBy = null;
  for (const todo of store.todos.values()) {
    if (todo.addedBy === id) todo.addedBy = null;
    if (todo.assigneeId === id) todo.assigneeId = null;
    if (todo.completedBy === id) todo.completedBy = null;
  }
}

function removeFilesOf(store: Store, ownerId: string): void {
  for (const [key, file] of store.files) {
    if (file.ownerId !== ownerId) continue;
    store.files.delete(key);
    store.filesToRemove.set(file.storageKey, new Date());
  }
}

export function removeGroup(store: Store, id: string): void {
  store.groups.delete(id);
  store.messageCounters.delete(id);
  for (const table of [store.reads, store.seen]) for (const key of table.keys()) if (key.startsWith(id)) table.delete(key);
  for (const [key, { groupId }] of store.messages) if (groupId === id) store.messages.delete(key);
  store.reactions = store.reactions.filter(({ messageId }) => store.messages.has(messageId));
  removeFilesOf(store, id);
  store.groupInvites.delete(id);
  for (const table of [store.groupMembers, store.groupRemovals]) for (const [key, { groupId }] of table) if (groupId === id) table.delete(key);
  removeEverythingOf(store, id);
}

function removeEverythingOf(store: Store, ownerId: string): void {
  for (const table of [store.categories, store.projects, store.todos, store.habits, store.entries, store.budgets, store.versions, store.deletions]) {
    removeOwned(table, ownerId);
  }
  store.counters.delete(ownerId);
}

function removeOwned(table: Map<string, { ownerId: string }>, ownerId: string): void {
  for (const [key, row] of table) if (row.ownerId === ownerId) table.delete(key);
}

interface ChangedRows {
  categories: StoredCategory;
  projects: StoredProject;
  todos: StoredTodo;
  habits: StoredHabit;
  habitDays: StoredHabitDay & { habitId: string };
  entries: StoredEntry;
  budgets: StoredBudget;
}

function rowsOf(store: Store, ownerId: string): { kind: RowKind; key: string; row: ChangedRows[RowKind] }[] {
  const of = <Kind extends Exclude<RowKind, "habitDays">>(kind: Kind) =>
    [...(store[kind] as Map<string, ChangedRows[Kind]>).values()]
      .filter((row) => row.ownerId === ownerId)
      .map((row) => ({ kind, key: (keyOfRow[kind] as (row: unknown) => string)(row), row }));
  const days = [...store.habitDays.values()].filter(({ habitId }) => store.habits.get(habitId)?.ownerId === ownerId);
  return [
    ...of("categories"),
    ...of("projects"),
    ...of("todos"),
    ...of("habits"),
    ...days.map((row) => ({ kind: "habitDays" as const, key: keyOfRow.habitDays(row), row })),
    ...of("entries"),
    ...of("budgets"),
  ];
}

/** What the triggers do in Postgres, but only when a phone asks: gives a new version to all that looks different now. */
export function noticeChanges(store: Store, ownerId: string): void {
  const counter = store.counters.get(ownerId) ?? { version: 0, prunedVersion: 0 };
  const version = counter.version + 1;
  const now = new Map(rowsOf(store, ownerId).map(({ kind, key, row }) => [`${ownerId} ${kind} ${key}`, { ownerId, kind, key, version, text: JSON.stringify(row) }]));
  for (const [id, one] of now) {
    if (store.versions.get(id)?.text === one.text) continue;
    store.versions.set(id, one);
    store.deletions.delete(id);
    counter.version = version;
  }
  for (const [id, { ownerId: owner, kind, key }] of store.versions) {
    if (owner !== ownerId || now.has(id)) continue;
    store.versions.delete(id);
    // The days go with their habit.
    if (kind !== "habitDays") store.deletions.set(id, { ownerId, kind, key, version, deletedAt: new Date() });
    counter.version = version;
  }
  store.counters.set(ownerId, counter);
}

/** One without a version came after the phone has asked for the state. It is for the next time. */
export const isInPage = (version = Infinity, key: string, { from, to, after }: Changed): boolean => version > from && version <= to && key > after;
export const byKey = (a: { key: string }, b: { key: string }): number => (a.key < b.key ? -1 : 1);

export const changedRows = <Kind extends RowKind>(store: Store, kind: Kind, ownerId: string, changed: Changed): ChangedRows[Kind][] =>
  rowsOf(store, ownerId)
    .filter((one) => one.kind === kind && isInPage(store.versions.get(`${ownerId} ${kind} ${one.key}`)?.version, one.key, changed))
    .sort(byKey)
    .slice(0, changed.limit)
    .map(({ row }) => structuredClone(row) as ChangedRows[Kind]);
