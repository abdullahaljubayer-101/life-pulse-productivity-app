import type { FieldTimes } from "@life-pulse/shared";
import type { Changed } from "./sync-repository.ts";
import type { SampleCount } from "./todo-repository.ts";

export interface StoredProject {
  id: string;
  ownerId: string;
  name: string;
  /** Like "2026-12-31". */
  deadline: string | null;
  finishedAt: Date | null;
  createdAt: Date;
  /** One of the examples that a new account starts with. */
  isSample: boolean;
  /** When the person has last changed it. */
  changedAt: Date | null;
  /** When each part was changed last, for a change that comes late from a phone. */
  fieldTimes: FieldTimes;
}

export type ProjectWithCounts = StoredProject & { todoCount: number; doneCount: number };
export type ProjectChange = Partial<Pick<StoredProject, "name" | "deadline" | "finishedAt" | "fieldTimes">> & { changedAt: Date };

/** Every method takes the owner, and finds nothing of anybody else. */
export interface ProjectRepository {
  /** Leaves out an id that is there already, and is then `false`. */
  add(projects: StoredProject[]): Promise<boolean>;
  find(ownerId: string, id: string): Promise<ProjectWithCounts | null>;
  list(ownerId: string): Promise<ProjectWithCounts[]>;
  listChanged(ownerId: string, changed: Changed): Promise<StoredProject[]>;
  /** The ones with a deadline from `from` to `to`. */
  listOfDays(ownerId: string, from: string, to: string): Promise<ProjectWithCounts[]>;
  /** The ones with this text in their name, the newest first. */
  search(ownerId: string, text: string, limit: number): Promise<ProjectWithCounts[]>;
  change(ownerId: string, id: string, change: ProjectChange): Promise<boolean>;
  /** The to-dos stay, without a project. */
  remove(ownerId: string, id: string): Promise<boolean>;

  countSamples(ownerId: string): Promise<SampleCount>;
  removeSamples(ownerId: string): Promise<void>;
}
