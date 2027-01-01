import { randomUUID } from "node:crypto";
import { Inject, Injectable } from "@nestjs/common";
import { requireRoomForGroup, type Group, type GroupPage, type LeftGroup, type NewGroup } from "@life-pulse/shared";
import { AppError, fieldError } from "../common/errors/app-error.ts";
import { notHere } from "../common/request/id.pipe.ts";
import { FilesService } from "../files/files.service.ts";
import { LiveService } from "../live/live.service.ts";
import { Limiter } from "../limits/limiter.ts";
import { countedFor, limits, newThingsOf } from "../limits/limits.ts";
import type { Database, Repositories } from "../ports/database.ts";
import type { Member, OwnGroup } from "../ports/group-repository.ts";
import { DATABASE } from "../ports/tokens.ts";
import type { User } from "../ports/user-repository.ts";
import { addNotice } from "../chat/notices.ts";
import { giveProjectsBack } from "../projects/project-changes.ts";
import { newChannelKey } from "./channel-key.ts";
import { canInvite, countOwn, toGroup } from "./group-answers.ts";
import { noGroup, onlyOwner } from "./group-role.guard.ts";

const canBeOwner = ({ kind }: Member): boolean => kind === "real" || kind === "demo";

/** Groups and who is in them. */
@Injectable()
export class GroupsService {
  constructor(
    @Inject(DATABASE) private readonly database: Database,
    private readonly limiter: Limiter,
    private readonly live: LiveService,
    private readonly files: FilesService,
  ) {}

  async list(user: User): Promise<Group[]> {
    const { groups } = this.database.repositories;
    const own = await groups.listOwn(user.id);
    const members = await groups.listMembers(own.map(({ id }) => id));
    return own.map((group) => toGroup(group, members));
  }

  async show(user: User, id: string): Promise<GroupPage> {
    const { groups } = this.database.repositories;
    const group = await groups.findOwn(user.id, id);
    if (!group) throw noGroup();
    const mayInvite = canInvite(group) && user.kind !== "guest";
    const invite = mayInvite ? await groups.findInvite(id) : null;
    return {
      group: toGroup(group, await groups.listMembers([id])),
      invite: invite && invite.expiresAt > new Date() ? { code: invite.code, expiresAt: invite.expiresAt.toISOString() } : null,
      canInvite: mayInvite,
      removed: group.role === "owner" ? (await groups.listRemovals(id)).map(({ userId, name }) => ({ id: userId, name })) : [],
    };
  }

  async add(user: User, { id = randomUUID(), name }: NewGroup): Promise<GroupPage> {
    // A guest is only here for one group, and can never be an owner.
    if (user.kind === "guest") throw new AppError("not_allowed", "To make a group of your own, please make an account.");
    await this.limiter.take(limits.changes, user.id);
    await this.database.change(user.id, async (own) => {
      // The id is there when the answer to the first try got lost, so the app sends it again.
      if (await own.groups.findOwn(user.id, id)) return;
      // An id of somebody else gives the same answer as one that is not there.
      if (await own.groups.find(id)) throw noGroup();
      await this.limiter.takeIn(own, newThingsOf(user), countedFor(user));
      requireRoomForGroup(countOwn(await own.groups.listOwn(user.id)), user.kind === "demo");
      const now = new Date();
      const group = { id, name, visitId: user.visitId, isSample: false, channelKey: newChannelKey(), createdAt: now };
      await own.groups.add(group, [{ userId: user.id, role: "owner", joinedAt: now }]);
      await addNotice(own, id, { kind: "made", byId: user.id, text: name });
    });
    return this.show(user, id);
  }

  async rename(user: User, id: string, name: string): Promise<GroupPage> {
    await this.changeAsOwner(user, id, async (own, group) => {
      if (group.name === name) return;
      await own.groups.change(id, { name });
      await addNotice(own, id, { kind: "renamed", byId: user.id, text: name });
    });
    this.live.tellNews({ user }, id);
    return this.show(user, id);
  }

  async remove(user: User, id: string): Promise<void> {
    const group = await this.changeAsOwner(user, id, async (own) => {
      await giveProjectsBack(own, id);
      await own.groups.remove(id);
    });
    this.live.tellMoved(group);
    this.files.cleanUpSoon();
  }

  /** With everything in them. Only a project that the person has brought goes back to them. */
  async removeSamples(user: User): Promise<void> {
    for (const { id } of (await this.database.repositories.groups.listOwn(user.id)).filter(({ isSample }) => isSample)) {
      const group = await this.database.change(id, async (own) => {
        const found = await own.groups.findOwn(user.id, id);
        if (found) await giveProjectsBack(own, id);
        if (found) await own.groups.remove(id);
        return found;
      });
      if (group) this.live.tellMoved(group);
    }
    this.files.cleanUpSoon();
  }

  async removeMember(user: User, id: string, memberId: string): Promise<GroupPage> {
    if (memberId === user.id) throw new AppError("not_allowed", "To go yourself, leave the group.");
    const group = await this.changeAsOwner(user, id, async (own) => {
      await own.messages.touchCards(id, { assigneeId: memberId });
      if (!(await own.groups.removeMember(id, memberId))) throw notHere("person");
      await own.groups.addRemoval(id, memberId, new Date());
      await addNotice(own, id, { kind: "removed", byId: user.id, personId: memberId });
      await own.groups.change(id, { channelKey: newChannelKey() });
    });
    this.live.tellMoved(group);
    return this.show(user, id);
  }

  async allowBack(user: User, id: string, memberId: string): Promise<GroupPage> {
    await this.changeAsOwner(user, id, (own) => own.groups.takeBackRemoval(id, memberId));
    return this.show(user, id);
  }

  async leave(user: User, id: string, newOwnerId?: string): Promise<LeftGroup> {
    await this.limiter.take(limits.changes, user.id);
    const { isDeleted, group } = await this.database.change(id, (own) => this.leaveIn(own, user, id, (next) => {
      if (!newOwnerId) throw fieldError("newOwnerId", "Please choose the new owner first.");
      const chosen = next.find(({ userId }) => userId === newOwnerId);
      if (!chosen) throw fieldError("newOwnerId", "This person cannot be the owner. Please choose somebody else.");
      return chosen;
    }));
    this.live.tellMoved(group);
    if (isDeleted) this.files.cleanUpSoon();
    return { isDeleted };
  }

  /**
   * Of each group, whoever joined first becomes the owner. It is one group after the other, because a transaction with
   * several could wait for another one that waits for it.
   */
  async leaveAll(user: User): Promise<void> {
    for (const { id } of await this.database.repositories.groups.listOwn(user.id)) {
      const left = await this.database.change(id, async (own) => ((await own.groups.findOwn(user.id, id)) ? this.leaveIn(own, user, id, ([oldest]) => oldest!) : null));
      if (left) this.live.tellMoved(left.group);
    }
  }

  /** Leaves every group and removes the account. */
  async removeAccount(user: User): Promise<void> {
    const { messages } = this.database.repositories;
    let isGone = false;
    while (!isGone) {
      await this.leaveAll(user);
      // Everywhere, also in groups that they have left before.
      for (const groupId of await messages.listGroupsWith(user.id)) {
        await this.database.change(groupId, (own) => own.messages.forgetPerson(groupId, user.id, new Date()));
        this.live.tellNews({ user }, groupId);
      }
      isGone = await this.database.change(user.id, async (own) => {
        // Another device can have made or joined a group a moment ago.
        if ((await own.groups.listOwn(user.id)).length > 0 || (await own.messages.listGroupsWith(user.id)).length > 0) return false;
        await own.users.remove(user.id);
        return true;
      });
    }
  }

  private async leaveIn(own: Repositories, user: User, id: string, choose: (next: Member[]) => Member): Promise<LeftGroup & { group: OwnGroup }> {
    const group = await own.groups.findOwn(user.id, id);
    if (!group) throw noGroup();
    if (group.role === "owner") {
      const next = (await own.groups.listMembers([id])).filter((member) => member.userId !== user.id && canBeOwner(member));
      // Nobody is left, or only guests and sample people.
      if (next.length === 0) {
        await giveProjectsBack(own, id);
        await own.groups.remove(id);
        return { isDeleted: true, group };
      }
      const { userId } = choose(next);
      // Without this, an account that is deleted at this moment would leave a group without an owner.
      await own.sync.takeTurn(userId);
      if (!(await own.groups.findOwn(userId, id))) throw new AppError("unavailable", "The group has just changed. Please try again.");
      await own.groups.setOwner(id, userId);
      await addNotice(own, id, { kind: "owner", byId: user.id, personId: userId });
    }
    // Their to-dos belong to nobody now, and the cards in the chat show it.
    await own.messages.touchCards(id, { assigneeId: user.id });
    await own.groups.removeMember(id, user.id);
    await addNotice(own, id, { kind: "left", byId: user.id });
    await own.groups.change(id, { channelKey: newChannelKey() });
    return { isDeleted: false, group };
  }

  /** Looks inside the transaction who the owner is, because that can have changed a moment ago. Gives the group as it was before. */
  private async changeAsOwner(user: User, id: string, work: (own: Repositories, group: OwnGroup) => Promise<unknown>): Promise<OwnGroup> {
    await this.limiter.take(limits.changes, user.id);
    return this.database.change(id, async (own) => {
      const group = await own.groups.findOwn(user.id, id);
      if (!group) throw noGroup();
      if (group.role !== "owner") throw onlyOwner();
      await work(own, group);
      return group;
    });
  }
}
