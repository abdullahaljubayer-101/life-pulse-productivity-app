import type { Group, Member as MemberAnswer } from "@life-pulse/shared";
import type { Member, OwnGroup, StoredGroup } from "../ports/group-repository.ts";
import type { User } from "../ports/user-repository.ts";

const kinds: Record<User["kind"], MemberAnswer["kind"]> = { real: "person", demo: "person", guest: "guest", sample: "sample" };

export const kindOf = (kind: User["kind"]): MemberAnswer["kind"] => kinds[kind];

/** The samples take no place of the groups that somebody can have. */
export const countOwn = (groups: StoredGroup[]): number => groups.filter(({ isSample }) => !isSample).length;
/** A sample group of a real account is only an example. In a demo, the same group is there to try everything. */
export const canInvite = ({ isSample, visitId }: StoredGroup): boolean => !isSample || visitId !== null;

/** Named one by one, so a new column never leaves the API by accident. */
export const toMember = ({ userId, name, kind, role }: Member): MemberAnswer => ({ id: userId, name, kind: kindOf(kind), isOwner: role === "owner" });

/** `members` can be the ones of several groups. */
export const toGroup = ({ id, name, role, isSample }: OwnGroup, members: Member[]): Group => ({
  id,
  name,
  isOwner: role === "owner",
  isSample,
  members: members.filter(({ groupId }) => groupId === id).map(toMember),
});
