import type { GroupRepository, Member, StoredGroup, StoredMember } from "../../../ports/group-repository.ts";
import { removeGroup, type RunStep, type Store } from "../store.ts";

const keyOf = (groupId: string, userId: string) => `${groupId} ${userId}`;
const firstJoined = (a: StoredMember, b: StoredMember) => a.joinedAt.getTime() - b.joinedAt.getTime() || (a.userId < b.userId ? -1 : 1);

export function createMemoryGroupRepository(run: RunStep): GroupRepository {
  const listOwn = (store: Store, userId: string) =>
    [...store.groupMembers.values()]
      .filter((one) => one.userId === userId)
      .sort((a, b) => a.joinedAt.getTime() - b.joinedAt.getTime() || (a.groupId < b.groupId ? -1 : 1))
      .map(({ groupId, role, joinedAt }) => structuredClone({ ...store.groups.get(groupId)!, role, joinedAt }));

  return {
    add: (group, members) =>
      run(({ groups, groupMembers }) => {
        groups.set(group.id, { ...group });
        for (const member of members) groupMembers.set(keyOf(group.id, member.userId), { ...member, groupId: group.id });
      }),

    findOwn: (userId, groupId) => run((store) => listOwn(store, userId).find(({ id }) => id === groupId) ?? null),
    listOwn: (userId) => run((store) => listOwn(store, userId)),
    find: (groupId) => run(({ groups }) => structuredClone(groups.get(groupId) ?? null)),
    countSamples: (userId) =>
      run(({ groups, groupMembers, messages, todos, projects }) => {
        const samples = [...groups.values()].filter((group) => group.isSample && groupMembers.has(keyOf(group.id, userId)));
        const isChanged = ({ id, createdAt }: StoredGroup) =>
          [...messages.values()].some((one) => one.groupId === id && one.authorId === userId && one.kind !== "notice" && one.createdAt > createdAt) ||
          [...todos.values(), ...projects.values()].some((one) => one.ownerId === id && (one.changedAt !== null || !one.isSample));
        return { all: samples.length, changed: samples.filter(isChanged).length };
      }),
    listOfVisit: (visitId) => run(({ groups }) => structuredClone([...groups.values()].filter((group) => group.visitId === visitId))),
    change: (groupId, change) =>
      run(({ groups }) => {
        const group = groups.get(groupId);
        if (group) groups.set(groupId, { ...group, ...change });
      }),
    remove: (groupId) => run((store) => removeGroup(store, groupId)),

    listMembers: (groupIds) =>
      run(({ groupMembers, users }) =>
        [...groupMembers.values()]
          .filter(({ groupId }) => groupIds.includes(groupId))
          .sort(firstJoined)
          .map((member): Member => {
            const { name, kind } = users.get(member.userId)!;
            return { ...member, name, kind };
          }),
      ),
    listOthers: (groupIds) =>
      run(({ projects, todos, groupMembers, users }) => {
        const named = [
          ...[...projects.values()].map(({ ownerId, sharedBy }) => ({ groupId: ownerId, id: sharedBy })),
          ...[...todos.values()].map(({ ownerId, completedBy }) => ({ groupId: ownerId, id: completedBy })),
        ].flatMap(({ groupId, id }) => (id && groupIds.includes(groupId) && !groupMembers.has(keyOf(groupId, id)) ? [{ groupId, id, name: users.get(id)!.name }] : []));
        return [...new Map(named.map((one) => [keyOf(one.groupId, one.id), one])).values()].sort((a, b) => (a.id < b.id ? -1 : 1));
      }),
    addMember: (member) =>
      run(({ groupMembers, messageCounters, reads }) => {
        const key = keyOf(member.groupId, member.userId);
        if (groupMembers.has(key)) return;
        groupMembers.set(key, { ...member });
        // What was written before is not new for them.
        reads.set(key, messageCounters.get(member.groupId)?.number ?? 0);
      }),
    setOwner: (groupId, userId) =>
      run(({ groupMembers }) => {
        for (const member of groupMembers.values()) if (member.groupId === groupId) member.role = member.userId === userId ? "owner" : "member";
      }),
    setSeen: (groupId, userId, now) =>
      run(({ groupMembers, seen }) => {
        const key = keyOf(groupId, userId);
        if (groupMembers.has(key)) seen.set(key, now);
      }),
    listSeen: (groupId, since) =>
      run(({ groupMembers, seen }) =>
        [...groupMembers.values()]
          .filter((member) => member.groupId === groupId && (seen.get(keyOf(groupId, member.userId)) ?? new Date(0)) >= since)
          .sort(firstJoined)
          .map(({ userId }) => userId),
      ),
    removeMember: (groupId, userId) =>
      run(({ groupMembers, todos, reads, seen }) => {
        for (const table of [reads, seen]) table.delete(keyOf(groupId, userId));
        for (const todo of todos.values()) if (todo.ownerId === groupId && todo.assigneeId === userId) todo.assigneeId = null;
        return groupMembers.delete(keyOf(groupId, userId));
      }),

    addRemoval: (groupId, userId, now) =>
      run(({ groupRemovals }) => {
        const key = keyOf(groupId, userId);
        if (!groupRemovals.has(key)) groupRemovals.set(key, { groupId, userId, removedAt: now });
      }),
    listRemovals: (groupId) =>
      run(({ groupRemovals, users }) =>
        [...groupRemovals.values()]
          .filter((one) => one.groupId === groupId)
          .sort((a, b) => a.removedAt.getTime() - b.removedAt.getTime() || (a.userId < b.userId ? -1 : 1))
          .map(({ userId }) => ({ userId, name: users.get(userId)!.name })),
      ),
    isRemoved: (groupId, userId) => run(({ groupRemovals }) => groupRemovals.has(keyOf(groupId, userId))),
    takeBackRemoval: (groupId, userId) => run(({ groupRemovals }) => groupRemovals.delete(keyOf(groupId, userId))),

    setInvite: (invite) =>
      run(({ groupInvites }) => {
        groupInvites.set(invite.groupId, { ...invite });
      }),
    findInvite: (groupId) => run(({ groupInvites }) => structuredClone(groupInvites.get(groupId) ?? null)),
    findByCode: (code) => run(({ groupInvites }) => structuredClone([...groupInvites.values()].find((one) => one.code === code) ?? null)),
    removeInvite: (groupId) =>
      run(({ groupInvites }) => {
        groupInvites.delete(groupId);
      }),
    removeOverInvites: (now) =>
      run(({ groupInvites }) => {
        const over = [...groupInvites.values()].filter(({ expiresAt }) => expiresAt <= now);
        for (const { groupId } of over) groupInvites.delete(groupId);
        return over.length;
      }),
  };
}
