import type { RowKind } from "@life-pulse/shared";

/** A part of what has changed: everything with a version after `from` and up to `to`. */
export interface Changed {
  from: number;
  to: number;
  /** Only what comes after this key, for the next page. Keys are sorted as plain text. */
  after: string;
  limit: number;
}

/** What is gone. Days go with their habit. */
export interface Deletion {
  kind: RowKind;
  key: string;
}

/**
 * For phones that ask what is new. An owner is a person or a group. Whatever happens to a thing of an owner gives it a new version, in every part of the API.
 * The repositories of the things list the changed ones with `listChanged`. Ask for the state first, and then for those.
 */
export interface SyncRepository {
  /** `version` is the newest one. Of what was deleted before `prunedVersion`, nothing is known any more. */
  state(ownerId: string): Promise<{ version: number; prunedVersion: number }>;
  /** Sorted by kind and key. `after` is both with a space in between. */
  listDeletions(ownerId: string, changed: Changed): Promise<Deletion[]>;

  /**
   * Only in a transaction. Other changes of this owner wait until its end. When it is about a group and a person, the group
   * comes first. In another order, two could wait for each other for ever.
   */
  takeTurn(ownerId: string): Promise<void>;

  /** Remembers a change of a phone. `false` when it was remembered already, so it must not count again. */
  remember(userId: string, changeId: string, now: Date): Promise<boolean>;
  forgetChanges(before: Date): Promise<number>;
  forgetDeletions(before: Date): Promise<number>;
}
