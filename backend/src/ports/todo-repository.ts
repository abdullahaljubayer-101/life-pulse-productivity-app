import type { FieldTimes, Priority, RepeatRule, Step } from "@life-pulse/shared";
import type { Changed } from "./sync-repository.ts";

export interface StoredTodo {
  id: string;
  /** A person, or the group of its project. */
  ownerId: string;
  projectId: string | null;
  categoryId: string | null;
  title: string;
  notes: string;
  /** Like "2026-12-31". */
  dueDay: string | null;
  /** Like "17:30". */
  dueTime: string | null;
  priority: Priority;
  repeat: RepeatRule | null;
  reminderMinutes: number | null;
  completedAt: Date | null;
  createdAt: Date;
  /** One of the examples that a new account starts with. */
  isSample: boolean;
  /** When the person has last changed it or ticked something off. */
  changedAt: Date | null;
  /** The finished to-do that this one came after, because it repeats. At most one comes after each. */
  followsId: string | null;
  steps: Step[];
  /** When each part was changed last, for a change that comes late from a phone. */
  fieldTimes: FieldTimes;
  // Only in a group. Each of them is `null` when this person has deleted the account.
  addedBy: string | null;
  /** The member who should do it. */
  assigneeId: string | null;
  completedBy: string | null;
}

export interface Named {
  id: string;
  name: string;
}
export type TodoWithNames = StoredTodo & {
  project: Named | null;
  category: Named | null;
  group: Named | null;
  assignee: Named | null;
  completer: Named | null;
};
export type TodoChange = Partial<Omit<StoredTodo, "id" | "createdAt" | "isSample">>;

/** `changed` are the ones that the person has changed. They are a part of `all`. */
export interface SampleCount {
  all: number;
  changed: number;
}

/** Every method takes the owner, and finds nothing of anybody else. */
export interface TodoRepository {
  /** Leaves out an id that is there already, and is then `false`. */
  add(todos: StoredTodo[]): Promise<boolean>;
  find(ownerId: string, id: string): Promise<TodoWithNames | null>;
  /** The same for somebody who looks at the own ones and those of all own groups. */
  findIn(ownerIds: string[], id: string): Promise<TodoWithNames | null>;
  /** Only in a transaction. Other requests that want to change this to-do wait until its end. */
  findToChange(ownerId: string, id: string): Promise<TodoWithNames | null>;
  /** The one that came after this finished one. */
  findFollower(ownerId: string, id: string): Promise<TodoWithNames | null>;

  listAll(ownerId: string): Promise<TodoWithNames[]>;
  listChanged(ownerId: string, changed: Changed): Promise<StoredTodo[]>;
  /** The own ones and those of a group that this person should do. All open ones, and those that were finished since this moment. */
  listCurrent(personId: string, finishedSince: Date): Promise<TodoWithNames[]>;
  listOfProject(ownerId: string, projectId: string): Promise<TodoWithNames[]>;
  /** The own ones and those of a group that this person should do. The ones of these days, and open ones that repeat and can come again until then. */
  listOfDays(personId: string, from: string, to: string): Promise<TodoWithNames[]>;
  /** The ones with this text in the title, the notes or a step. Open ones are first, then the newest. */
  search(ownerIds: string[], text: string, limit: number): Promise<TodoWithNames[]>;
  count(ownerId: string): Promise<{ all: number; open: number }>;

  /** `steps` replaces all of them. */
  change(ownerId: string, id: string, change: TodoChange): Promise<boolean>;
  remove(ownerId: string, id: string): Promise<boolean>;
  removeOfProject(ownerId: string, projectId: string, until: Date): Promise<void>;

  countSamples(ownerId: string): Promise<SampleCount>;
  removeSamples(ownerId: string): Promise<void>;
}
