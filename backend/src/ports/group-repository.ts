import type { User } from "./user-repository.ts";

export interface StoredGroup {
  id: string;
  name: string;
  /** The demo visit that it belongs to. */
  visitId: string | null;
  /** One of the examples that a new account starts with. */
  isSample: boolean;
  /** The last part of the name of its live channel. */
  channelKey: string;
  createdAt: Date;
}
export type GroupChange = Partial<Pick<StoredGroup, "name" | "channelKey">>;

export type GroupRole = "owner" | "member";
export interface StoredMember {
  groupId: string;
  userId: string;
  role: GroupRole;
  joinedAt: Date;
}
export type Member = StoredMember & Pick<User, "name" | "kind">;
/** A group, as one of its members sees it. */
export type OwnGroup = StoredGroup & Pick<StoredMember, "role" | "joinedAt">;

export interface Invite {
  groupId: string;
  code: string;
  expiresAt: Date;
}

/**
 * Who may see what is asked with `findOwn`. Everything else takes the id of a group, so ask that first. In a transaction
 * that changes members, first wait with `sync.takeTurn`. Then two people cannot do it at the same moment.
 */
export interface GroupRepository {
  add(group: StoredGroup, members: Omit<StoredMember, "groupId">[]): Promise<void>;
  /** `null` for everybody who is not a member now. */
  findOwn(userId: string, groupId: string): Promise<OwnGroup | null>;
  /** The ones that somebody joined first are first. */
  listOwn(userId: string): Promise<OwnGroup[]>;
  find(groupId: string): Promise<StoredGroup | null>;
  /** The sample groups of this person. `changed` are the ones where they have written something, or changed or added to-dos. */
  countSamples(userId: string): Promise<{ all: number; changed: number }>;
  listOfVisit(visitId: string): Promise<StoredGroup[]>;
  change(groupId: string, change: GroupChange): Promise<void>;
  /** With everything that belongs to it. */
  remove(groupId: string): Promise<void>;

  /** Of all these groups. Whoever joined first is first. */
  listMembers(groupIds: string[]): Promise<Member[]>;
  /** People who are not in these groups any more, but have shared a project there or ticked something off. */
  listOthers(groupIds: string[]): Promise<{ groupId: string; id: string; name: string }[]>;
  /** Does nothing for somebody who is in the group already. */
  addMember(member: StoredMember): Promise<void>;
  /** The owner before becomes a member. */
  setOwner(groupId: string, userId: string): Promise<void>;
  /** This person has the chat on the screen. */
  setSeen(groupId: string, userId: string, now: Date): Promise<void>;
  /** Who has had it on the screen since then. */
  listSeen(groupId: string, since: Date): Promise<string[]>;
  /** Their to-dos belong to nobody then. */
  removeMember(groupId: string, userId: string): Promise<boolean>;

  /** People who may not come back. */
  addRemoval(groupId: string, userId: string, now: Date): Promise<void>;
  listRemovals(groupId: string): Promise<{ userId: string; name: string }[]>;
  isRemoved(groupId: string, userId: string): Promise<boolean>;
  takeBackRemoval(groupId: string, userId: string): Promise<boolean>;

  /** Takes the place of the link before. */
  setInvite(invite: Invite): Promise<void>;
  findInvite(groupId: string): Promise<Invite | null>;
  findByCode(code: string): Promise<Invite | null>;
  removeInvite(groupId: string): Promise<void>;
  /** The links that nobody can use any more. */
  removeOverInvites(now: Date): Promise<number>;
}
