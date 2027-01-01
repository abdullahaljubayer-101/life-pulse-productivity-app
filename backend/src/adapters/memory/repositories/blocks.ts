import type { BlockRepository } from "../../../ports/block-repository.ts";
import type { RunStep } from "../store.ts";

export function createMemoryBlockRepository(run: RunStep): BlockRepository {
  return {
    list: (userId) =>
      run(({ blocks, users }) =>
        blocks
          .filter((one) => one.userId === userId)
          .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime() || (a.blockedId < b.blockedId ? -1 : 1))
          .map(({ blockedId }) => ({ id: blockedId, name: users.get(blockedId)!.name })),
      ),
    add: (userId, blockedId, createdAt) =>
      run(({ blocks }) => {
        if (!blocks.some((one) => one.userId === userId && one.blockedId === blockedId)) blocks.push({ userId, blockedId, createdAt });
      }),
    remove: (userId, blockedId) =>
      run((store) => {
        store.blocks = store.blocks.filter((one) => one.userId !== userId || one.blockedId !== blockedId);
      }),
    hasMet: (userId, otherId) =>
      run(({ groupMembers, messages }) => {
        const members = [...groupMembers.values()];
        const ownGroups = new Set(members.filter((member) => member.userId === userId).map(({ groupId }) => groupId));
        return (
          members.some((member) => member.userId === otherId && ownGroups.has(member.groupId)) ||
          [...messages.values()].some(({ authorId, groupId }) => authorId === otherId && ownGroups.has(groupId))
        );
      }),

    addReport: (userId, messageId) =>
      run(({ reports }) => {
        const key = `${userId} ${messageId}`;
        if (reports.has(key)) return false;
        reports.add(key);
        return true;
      }),
    takeBackReport: (userId, messageId) => run(({ reports }) => void reports.delete(`${userId} ${messageId}`)),
  };
}
