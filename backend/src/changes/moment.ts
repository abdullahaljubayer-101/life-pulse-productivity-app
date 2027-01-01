import { changedParts, type Day } from "@life-pulse/shared";
import type { Repositories } from "../ports/database.ts";
import type { OwnGroup } from "../ports/group-repository.ts";
import type { User } from "../ports/user-repository.ts";

/** Who changes something, and when. The parts of the app have one function for each change, and it gets this first. */
export interface Moment {
  /** Inside one transaction. When a rule says no, nothing is saved. */
  own: Repositories;
  user: User;
  /** Whose thing it is: the person, or the group of a shared project. */
  ownerId: string;
  /** All groups of the person. */
  groups: OwnGroup[];
  at: Date;
  /** The day that it was then for the person. */
  today: Day;
  /**
   * The phone had no internet then, and sends the change only now. It could not know what has happened in other places.
   * So whatever somebody has changed later stays, and a project that is gone by now is left out.
   */
  isLate: boolean;
  /** Throws when the person has added too much today. */
  countNewThing: () => Promise<void>;
}

/** Everything that the person can see: the own things, and those of all own groups. */
export const visibleOwners = ({ user, groups }: Pick<Moment, "user" | "groups">): string[] => [user.id, ...groups.map(({ id }) => id)];
export const isShared = ({ user, ownerId }: Pick<Moment, "user" | "ownerId">): boolean => ownerId !== user.id;
/** For the rules about who may delete something in a group. */
export const viewerOf = ({ user, groups }: Pick<Moment, "user" | "groups">, groupId: string) => ({
  personId: user.id,
  isGroupOwner: groups.some(({ id, role }) => id === groupId && role === "owner"),
});

/**
 * What somebody really changes. A form can send everything that stands in it, also what was not touched. Such a part
 * must not look newer than a change of it that is still on a phone without internet.
 */
export const touchedParts = <Input extends object>({ isLate }: Moment, before: Partial<Record<keyof Input, unknown>>, input: Input): Partial<Input> =>
  isLate ? input : changedParts(before as Input, input);
