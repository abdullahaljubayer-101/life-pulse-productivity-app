import type { FieldTimes } from "@life-pulse/shared";
import type { Changed } from "./sync-repository.ts";
import type { Named, SampleCount } from "./todo-repository.ts";

export interface StoredProject {
  id: string;
  /** A person or a group. */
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
  /** Who has brought it into the group. `null` for a private one, and when this person has deleted the account. */
  sharedBy: string | null;
}

export type ProjectWithCounts = StoredProject & { todoCount: number; doneCount: number; group: Named | null; sharer: Named | null };
export type ProjectChange = Partial<Pick<StoredProject, "name" | "deadline" | "finishedAt" | "fieldTimes" | "sharedBy">> & { changedAt: Date };

/** Every method takes the owners, and finds nothing of anybody else. Somebody sees the own ones and those of all own groups. */
export interface ProjectRepository {
  /** Leaves out an id that is there already, and is then `false`. */
  add(projects: StoredProject[]): Promise<boolean>;
  find(ownerId: string, id: string): Promise<ProjectWithCounts | null>;
  /** The same for somebody who looks at the own ones and those of all own groups. */
  findIn(ownerIds: string[], id: string): Promise<ProjectWithCounts | null>;
  list(ownerIds: string[]): Promise<ProjectWithCounts[]>;
  /** The ones that this person has brought into a group, also one that the person has left. */
  listSharedBy(userId: string, groupId: string): Promise<ProjectWithCounts[]>;
  listChanged(ownerId: string, changed: Changed): Promise<StoredProject[]>;
  /** The ones with a deadline from `from` to `to`. */
  listOfDays(ownerIds: string[], from: string, to: string): Promise<ProjectWithCounts[]>;
  /** The ones with this text in their name, the newest first. */
  search(ownerIds: string[], text: string, limit: number): Promise<ProjectWithCounts[]>;
  change(ownerId: string, id: string, change: ProjectChange): Promise<boolean>;
  /**
   * Gives the project with all its to-dos to another owner. The to-dos lose their category, and nobody has to do
   * them. If one repeats and the next one of it is not in this project, only the next one goes on. They could not find each
   * other any more, and taking back a tick would start a second row.
   */
  move(ownerId: string, id: string, newOwnerId: string, sharedBy: string | null): Promise<boolean>;
  /** The to-dos stay, without a project. */
  remove(ownerId: string, id: string): Promise<boolean>;

  countSamples(ownerId: string): Promise<SampleCount>;
  removeSamples(ownerId: string): Promise<void>;
}
