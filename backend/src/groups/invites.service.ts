import { randomBytes, randomUUID } from "node:crypto";
import { Inject, Injectable } from "@nestjs/common";
import {
  firstPreferences, groupTexts, inviteCodeFrom, inviteCodeLength, inviteCodeSchema, mostGuests, requireRoomForGroup, requireRoomForMember, type GroupPage, type Invite as InviteAnswer,
  type InvitePreview, type joinDemoSchema,
} from "@life-pulse/shared";
import type { z } from "zod";
import { AppError } from "../common/errors/app-error.ts";
import { LiveService } from "../live/live.service.ts";
import { Limiter } from "../limits/limiter.ts";
import { limits } from "../limits/limits.ts";
import type { Database, Repositories } from "../ports/database.ts";
import type { Invite, OwnGroup } from "../ports/group-repository.ts";
import { DATABASE } from "../ports/tokens.ts";
import type { User } from "../ports/user-repository.ts";
import { addNotice } from "../chat/notices.ts";
import { canInvite, countOwn } from "./group-answers.ts";
import { noGroup } from "./group-role.guard.ts";
import { GroupsService } from "./groups.service.ts";

const lifeOfALink = 7 * 24 * 60 * 60_000;

/** The link of a group. There is one at a time, and it works for 7 days or until a demo ends. */
@Injectable()
export class InvitesService {
  constructor(
    @Inject(DATABASE) private readonly database: Database,
    private readonly limiter: Limiter,
    private readonly groups: GroupsService,
    private readonly live: LiveService,
  ) {}

  async open(user: User, group: OwnGroup): Promise<InviteAnswer> {
    await this.limiter.take(limits.changes, user.id);
    if (!canInvite(group)) throw new AppError("not_allowed", "This is a sample group. To invite people, make a group of your own.");
    const { code, expiresAt } = await this.database.change(group.id, async (own) => {
      if (!(await own.groups.findOwn(user.id, group.id))) throw noGroup();
      const known = await own.groups.findInvite(group.id);
      if (known && known.expiresAt > new Date()) return known;
      const visit = group.visitId ? await own.visits.find(group.visitId) : null;
      const invite = { groupId: group.id, code: inviteCodeFrom(randomBytes(inviteCodeLength)), expiresAt: visit?.endsAt ?? new Date(Date.now() + lifeOfALink) };
      await own.groups.setInvite(invite);
      return invite;
    });
    return { code, expiresAt: expiresAt.toISOString() };
  }

  async end(user: User, { id }: OwnGroup): Promise<void> {
    await this.limiter.take(limits.changes, user.id);
    await this.database.repositories.groups.removeInvite(id);
  }

  async preview(text: string): Promise<InvitePreview> {
    const { groups } = this.database.repositories;
    const group = await groups.find((await this.find(this.database.repositories, readCode(text))).groupId);
    if (!group) throw overLink();
    return { name: group.name, memberCount: (await groups.listMembers([group.id])).length, isDemo: group.visitId !== null };
  }

  async join(user: User, code: string): Promise<GroupPage> {
    await this.limiter.take(limits.changes, user.id);
    const { groupId } = await this.find(this.database.repositories, code);
    await this.database.change(groupId, async (own) => {
      await own.sync.takeTurn(user.id);
      // Once more, because the owner can have ended the link a moment ago.
      await this.find(own, code);
      const group = await own.groups.find(groupId);
      if (!group) throw overLink();
      if (await own.groups.findOwn(user.id, groupId)) return;
      if (user.kind !== "real" || group.visitId !== null) throw otherWorld(user);
      if (await own.groups.isRemoved(groupId, user.id)) {
        throw removedBefore();
      }
      requireRoomForGroup(countOwn(await own.groups.listOwn(user.id)), false);
      requireRoomForMember((await own.groups.listMembers([groupId])).length);
      await own.groups.addMember({ groupId, userId: user.id, role: "member", joinedAt: new Date() });
      await addNotice(own, groupId, { kind: "joined", byId: user.id });
    });
    this.live.tellNews({ user }, groupId);
    return this.groups.show(user, groupId);
  }

  /**
   * Makes somebody without an account a guest of a demo visit. The same browser comes back as the same guest. A link of
   * another group or another visit makes a new one.
   */
  async joinAsGuest({ code, name, timeZone = firstPreferences.timeZone }: z.output<typeof joinDemoSchema>, before: User | null): Promise<{ guest: User; groupId: string; endsAt: Date }> {
    const { groupId } = await this.find(this.database.repositories, code);
    const joined = await this.database.change(groupId, async (own) => {
      await this.find(own, code);
      const group = await own.groups.find(groupId);
      const visit = group?.visitId ? await own.visits.find(group.visitId) : null;
      if (!group) throw overLink();
      if (!visit) throw new AppError("not_allowed", "To join this group, log in or make an account.");
      const known = before?.visitId === visit.id && !(await own.groups.listOwn(before.id)).some(({ id }) => id !== groupId) ? before : null;
      if (known && (await own.groups.findOwn(known.id, groupId))) return { guest: known, groupId, endsAt: visit.endsAt };
      if (known && (await own.groups.isRemoved(groupId, known.id))) throw removedBefore();

      const members = await own.groups.listMembers([groupId]);
      requireRoomForMember(members.length);
      // Everybody who joins a group of this visit waits here for the same person, so there are never too many guests.
      await own.sync.takeTurn(members.find(({ role }) => role === "owner")!.userId);
      const now = new Date();
      const guest: User = known ?? { ...firstPreferences, id: randomUUID(), kind: "guest", authSubject: null, visitId: visit.id, email: "guest@example.com", name, photoFileId: null, timeZone, createdAt: now };
      if (!known) {
        if ((await own.users.countGuests(visit.id)) >= mostGuests) throw new AppError("not_allowed", `A demo has room for ${mostGuests} guests, and they were all here already.`);
        await own.users.create(guest);
      }
      await own.groups.addMember({ groupId, userId: guest.id, role: "member", joinedAt: now });
      await addNotice(own, groupId, { kind: "joined", byId: guest.id });
      return { guest, groupId, endsAt: visit.endsAt };
    });
    this.live.tellNews({ user: joined.guest }, groupId);
    return joined;
  }

  private async find({ groups }: Repositories, code: string): Promise<Invite> {
    const invite = await groups.findByCode(code);
    if (!invite || invite.expiresAt <= new Date()) throw overLink();
    return invite;
  }
}

/** The same for a code that never was one. */
const overLink = () => new AppError("not_found", "This link does not work any more. Please ask for a new one.");
const removedBefore = () => new AppError("not_allowed", "The owner has removed you from this group. Only the owner can let you come back.");
/** Real groups and the ones of a demo visit never mix. */
const otherWorld = ({ kind }: User) =>
  kind === "real"
    ? new AppError("not_allowed", groupTexts.demoInBrowser)
    : new AppError("demo_limited", "In the demo, you can only use the groups of your own visit. Make an account to join this one.");

function readCode(text: string): string {
  const { success, data } = inviteCodeSchema.safeParse(text);
  if (!success) throw overLink();
  return data;
}
