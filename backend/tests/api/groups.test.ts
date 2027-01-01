import type { Server } from "node:http";
import type { INestApplication } from "@nestjs/common";
import { groupPageSchema, groupRoom, groupsSchema, invitePreviewSchema, inviteSchema, leftGroupSchema, newId, type GroupPage } from "@life-pulse/shared";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MemoryAuthProvider } from "../../src/adapters/memory/auth-provider.ts";
import { createMemoryDatabase } from "../../src/adapters/memory/database.ts";
import { GroupsService } from "../../src/groups/groups.service.ts";
import type { Database } from "../../src/ports/database.ts";
import { openBrowser, openPhone, refusalOf, type Device } from "../helpers/devices.ts";
import { aGuest, aSamplePerson, minutesLater, noon } from "../helpers/people.ts";
import { signedIn } from "../helpers/signed-in.ts";
import { startApp } from "../helpers/start-app.ts";

let app: INestApplication<Server>;
let database: Database;
let auth: MemoryAuthProvider;
let tisha: Device;
let rafi: Device;
let stranger: Device;
beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["Date"], now: noon });
  [database, auth] = [createMemoryDatabase(), new MemoryAuthProvider()];
  app = await startApp({ database, auth });
  tisha = await signedIn(app, auth, "tisha");
  rafi = await signedIn(app, auth, "rafi", openPhone(app));
  stranger = await signedIn(app, auth, "stranger");
});
afterEach(async () => {
  vi.useRealTimers();
  await app.close();
});

const make = async (device: Device, name = "Weekend Team") => groupPageSchema.parse((await device.send("post", "/groups", { name })).body).group;
const show = async (device: Device, id: string) => groupPageSchema.parse((await device.send("get", `/groups/${id}`)).body);
/** Without the two samples that everybody starts with. */
const list = async (device: Device) => groupsSchema.parse((await device.send("get", "/groups")).body).groups.filter(({ isSample }) => !isSample);
const invite = async (device: Device, id: string) => inviteSchema.parse((await device.send("put", `/groups/${id}/invite`)).body);
const join = (device: Device, code: string) => device.send("post", "/invites/join", { code });
const preview = async (code: string) => openBrowser(app).send("get", `/invites/${code}`);
const idOf = async (device: Device) => ((await device.send("get", "/me")).body as { id: string }).id;
const channelOf = async (id: string) => (await database.repositories.groups.find(id))!.channelKey;
const names = ({ group }: Pick<GroupPage, "group">) => group.members.map(({ name, isOwner }) => (isOwner ? `${name}*` : name));
/** Tisha is the owner, and the others join in this order. */
const team = async (...others: Device[]) => {
  const { id } = await make(tisha);
  const { code } = await invite(tisha, id);
  for (const [index, other] of others.entries()) {
    vi.setSystemTime(minutesLater(index + 1));
    expect((await join(other, code)).status).toBe(200);
  }
  return { id, code };
};
const setName = (device: Device, name: string) => device.send("patch", "/me", { name });

describe("a group", () => {
  it("belongs to whoever makes it, and only its members see it", async () => {
    await setName(tisha, "Tisha");
    const group = await make(tisha, "  Cox's Bazar trip ");
    expect(group).toMatchObject({ name: "Cox's Bazar trip", isOwner: true, isSample: false });
    expect(await list(tisha)).toEqual([group]);
    expect(names(await show(tisha, group.id))).toEqual(["Tisha*"]);
    expect(await list(rafi)).toEqual([]);
  });

  it("is made once, also when the app sends it again", async () => {
    const id = newId(Date.now());
    for (let round = 0; round < 2; round++) expect((await tisha.send("post", "/groups", { id, name: "Trip" })).status).toBe(201);
    expect(await list(tisha)).toHaveLength(1);
    expect(refusalOf(await stranger.send("post", "/groups", { id, name: "Mine" })).code).toBe("not_found");
    expect((await show(tisha, id)).group.name).toBe("Trip");
  });

  it("is not there for a stranger, whatever they try", async () => {
    const { id } = await team(rafi);
    const rafisId = await idOf(rafi);
    const answers = [
      await stranger.send("get", `/groups/${id}`),
      await stranger.send("patch", `/groups/${id}`, { name: "Mine" }),
      await stranger.send("delete", `/groups/${id}`),
      await stranger.send("post", `/groups/${id}/leave`, {}),
      await stranger.send("delete", `/groups/${id}/members/${rafisId}`),
      await stranger.send("delete", `/groups/${id}/removed/${rafisId}`),
      await stranger.send("put", `/groups/${id}/invite`),
      await stranger.send("delete", `/groups/${id}/invite`),
      await stranger.send("get", `/groups/${newId(Date.now())}`),
    ];
    for (const answer of answers) expect(refusalOf(answer)).toMatchObject({ code: "not_found", message: "This group is not here any more." });
    expect((await show(tisha, id)).group).toMatchObject({ name: "Weekend Team", members: [{}, {}] });
    for (const path of ["/groups", `/groups/${id}`]) expect((await openBrowser(app).send("get", path)).status).toBe(401);
  });

  it("is changed only by its owner", async () => {
    const { id } = await team(rafi);
    const tishasId = await idOf(tisha);
    const answers = [
      await rafi.send("patch", `/groups/${id}`, { name: "Mine" }),
      await rafi.send("delete", `/groups/${id}`),
      await rafi.send("delete", `/groups/${id}/members/${tishasId}`),
      await rafi.send("delete", `/groups/${id}/removed/${tishasId}`),
      await rafi.send("delete", `/groups/${id}/invite`),
    ];
    for (const answer of answers) expect(refusalOf(answer)).toMatchObject({ code: "not_allowed", message: "Only the owner of the group can do this." });

    const renamed = groupPageSchema.parse((await tisha.send("patch", `/groups/${id}`, { name: "Team" })).body);
    expect([renamed.group.name, (await show(rafi, id)).group.name]).toEqual(["Team", "Team"]);
    expect((await tisha.send("delete", `/groups/${id}`)).status).toBe(204);
    expect([await list(tisha), await list(rafi)]).toEqual([[], []]);
  });

  it("needs a name", async () => {
    expect(refusalOf(await tisha.send("post", "/groups", { name: " " })).fields).toEqual({ name: "Please write a name." });
    expect((await tisha.send("post", "/groups", { name: "x".repeat(61) })).status).toBe(400);
  });
});

describe("the link of a group", () => {
  it("is the same for every member, works for 7 days, and then there is a new one", async () => {
    const { id, code } = await team(rafi);
    expect(code).toMatch(/^[A-Z2-9]{10}$/);
    expect(await invite(rafi, id)).toEqual({ code, expiresAt: minutesLater(7 * 24 * 60).toISOString() });
    expect((await show(rafi, id)).invite?.code).toBe(code);

    vi.setSystemTime(minutesLater(7 * 24 * 60));
    expect((await show(tisha, id)).invite).toBeNull();
    expect((await preview(code)).status).toBe(404);
    expect(refusalOf(await join(stranger, code)).message).toBe("This link does not work any more. Please ask for a new one.");
    expect((await invite(tisha, id)).code).not.toBe(code);
  });

  it("shows only the name and how many people there are, before somebody joins", async () => {
    const { code } = await team(rafi);
    const shown = (await preview(`${code.slice(0, 5).toLowerCase()}-${code.slice(5)}`)).body as object;
    expect(shown).toEqual({ name: "Weekend Team", memberCount: 2, isDemo: false });
    expect(invitePreviewSchema.strict().safeParse(shown).success).toBe(true);
  });

  it("ends when the owner says so, or with the group", async () => {
    const { id, code } = await team();
    expect((await tisha.send("delete", `/groups/${id}/invite`)).status).toBe(204);
    expect((await join(rafi, code)).status).toBe(404);
    const { code: next } = await invite(tisha, id);
    await tisha.send("delete", `/groups/${id}`);
    expect((await join(rafi, next)).status).toBe(404);
  });

  it("is understood as a whole address too, and a wrong one is explained", async () => {
    const { id, code } = await team();
    expect((await join(rafi, `https://life-pulse-web.vercel.app/join/${code.slice(0, 5)}-${code.slice(5)}`)).status).toBe(200);
    expect(refusalOf(await join(stranger, "hello")).fields).toEqual({ code: "A code has 10 letters and numbers, like ABCDE-23456." });
    expect((await preview("hello")).status).toBe(404);
    expect((await preview("AAAAA-AAAAA")).status).toBe(404);
    expect((await show(tisha, id)).group.members).toHaveLength(2);
  });

  it("joins once, however often it is opened", async () => {
    const { id, code } = await team(rafi, rafi);
    expect((await join(tisha, code)).status).toBe(200);
    expect((await show(tisha, id)).group.members.map(({ isOwner }) => isOwner)).toEqual([true, false]);
  });

  it("stops when the group is full", async () => {
    const { id, code } = await team();
    for (let count = 1; count < groupRoom.members; count++) expect((await join(await signedIn(app, auth, `person-${count}`), code)).status).toBe(200);
    expect(refusalOf(await join(rafi, code))).toMatchObject({ code: "not_allowed", message: "This group is full. There is room for 10 people." });
    expect((await show(tisha, id)).group.members).toHaveLength(groupRoom.members);
  });
});

describe("somebody who leaves", () => {
  it("does not see the group any more, and the live channel gets another name", async () => {
    const { id } = await team(rafi);
    const channel = await channelOf(id);
    expect(leftGroupSchema.parse((await rafi.send("post", `/groups/${id}/leave`, {})).body)).toEqual({ isDeleted: false });
    expect((await rafi.send("get", `/groups/${id}`)).status).toBe(404);
    expect((await show(tisha, id)).group.members).toHaveLength(1);
    expect(await channelOf(id)).not.toBe(channel);
  });

  it("can come back with a link, because nobody has removed them", async () => {
    const { id, code } = await team(rafi);
    await rafi.send("post", `/groups/${id}/leave`, {});
    expect((await join(rafi, code)).status).toBe(200);
  });

  it("chooses the next owner first, when they are the owner", async () => {
    const { id } = await team(rafi, stranger);
    expect(refusalOf(await tisha.send("post", `/groups/${id}/leave`, {})).fields).toEqual({ newOwnerId: "Please choose the new owner first." });
    for (const newOwnerId of [await idOf(tisha), newId(Date.now())]) {
      expect((await tisha.send("post", `/groups/${id}/leave`, { newOwnerId })).status).toBe(400);
    }
    expect((await tisha.send("post", `/groups/${id}/leave`, { newOwnerId: await idOf(stranger) })).status).toBe(200);
    expect((await show(stranger, id)).group).toMatchObject({ isOwner: true, members: [{ isOwner: false }, { isOwner: true }] });
  });

  it("ends the group when nobody else is in it", async () => {
    const { id } = await team();
    expect((await tisha.send("post", `/groups/${id}/leave`, {})).body).toEqual({ isDeleted: true });
    expect(await database.repositories.groups.find(id)).toBeNull();
  });

  it("never leaves it to guests and sample people", async () => {
    const { id } = await team();
    const visit = { id: newId(Date.now()), createdAt: noon, endsAt: minutesLater(60) };
    await database.repositories.visits.create(visit);
    const [guest, imran] = [aGuest(visit), aSamplePerson()];
    await database.repositories.users.create(guest);
    await database.repositories.users.addSamplePeople([imran]);
    for (const { id: userId } of [guest, imran]) await database.repositories.groups.addMember({ groupId: id, userId, role: "member", joinedAt: new Date() });

    expect((await show(tisha, id)).group.members.map(({ kind }) => kind).sort()).toEqual(["guest", "person", "sample"]);
    expect((await tisha.send("post", `/groups/${id}/leave`, { newOwnerId: guest.id })).body).toEqual({ isDeleted: true });
    expect(await database.repositories.groups.find(id)).toBeNull();
    expect(await database.repositories.users.find(imran.id)).not.toBeNull();
  });

  it("and a guest cannot make a group either", async () => {
    const visit = { id: newId(Date.now()), createdAt: noon, endsAt: minutesLater(60) };
    await database.repositories.visits.create(visit);
    const guest = aGuest(visit);
    await database.repositories.users.create(guest);
    await expect(app.get(GroupsService).add(guest, { name: "Mine" })).rejects.toThrow("To make a group of your own, please make an account.");
    expect(await database.repositories.groups.listOwn(guest.id)).toEqual([]);
  });

  it("gives the group to whoever joined first, when the account is deleted", async () => {
    const { id } = await team(rafi, stranger);
    const alone = await make(tisha, "Only me");
    expect((await tisha.send("post", "/me/delete", { password: "right password 1" })).status).toBe(200);
    expect((await show(rafi, id)).group).toMatchObject({ isOwner: true, members: [{ isOwner: true }, { isOwner: false }] });
    expect(await database.repositories.groups.find(alone.id)).toBeNull();
  });
});

describe("somebody who was removed", () => {
  it("is out at once and cannot come back before the owner allows it", async () => {
    await setName(rafi, "Rafi");
    const { id, code } = await team(rafi);
    const [rafisId, channel] = [await idOf(rafi), await channelOf(id)];
    const page = groupPageSchema.parse((await tisha.send("delete", `/groups/${id}/members/${rafisId}`)).body);
    expect(page).toMatchObject({ group: { members: [{ isOwner: true }] }, removed: [{ id: rafisId, name: "Rafi" }] });
    expect(await channelOf(id)).not.toBe(channel);
    expect((await rafi.send("get", `/groups/${id}`)).status).toBe(404);
    expect(refusalOf(await join(rafi, code)).message).toBe("The owner has removed you from this group. Only the owner can let you come back.");
    const { code: newCode } = await invite(tisha, id);
    expect((await join(rafi, newCode)).status).toBe(403);

    await join(stranger, code);
    expect((await show(stranger, id)).removed).toEqual([]);
    expect(groupPageSchema.parse((await tisha.send("delete", `/groups/${id}/removed/${rafisId}`)).body).removed).toEqual([]);
    expect((await join(rafi, code)).status).toBe(200);
  });

  it("is never the owner, and never somebody who is not there", async () => {
    const { id } = await team(rafi);
    expect(refusalOf(await tisha.send("delete", `/groups/${id}/members/${await idOf(tisha)}`)).message).toBe("To go yourself, leave the group.");
    expect((await tisha.send("delete", `/groups/${id}/members/${await idOf(stranger)}`)).status).toBe(404);
  });
});

describe("in the demo", () => {
  it("groups belong to the own visit, and never mix with the ones of real people", async () => {
    const visitor = openBrowser(app);
    await visitor.send("post", "/demo", {});
    const { id, members } = await make(visitor);
    expect(members).toMatchObject([{ name: "Nadia", kind: "person", isOwner: true }]);
    const { code, expiresAt } = await invite(visitor, id);
    expect(expiresAt).toBe(minutesLater(24 * 60).toISOString());
    expect((await preview(code)).body).toMatchObject({ isDemo: true });
    expect(refusalOf(await join(tisha, code)).message).toBe("This group belongs to a demo. Please open its link in a browser.");

    const other = openBrowser(app);
    await other.send("post", "/demo", {});
    expect(refusalOf(await join(other, code)).code).toBe("demo_limited");
    const { code: real } = await team();
    expect(refusalOf(await join(visitor, real)).code).toBe("demo_limited");

    await visitor.send("post", "/auth/sign-out");
    expect(await database.repositories.groups.find(id)).toBeNull();
  });

  it("there is room for 5 groups, and for 20 with an account", async () => {
    const visitor = openBrowser(app);
    await visitor.send("post", "/demo", {});
    for (const [device, room] of [[visitor, groupRoom.demoGroups], [tisha, groupRoom.groups]] as const) {
      while ((await list(device)).length < room) await make(device);
      expect(refusalOf(await device.send("post", "/groups", { name: "One more" })).message).toContain(`${room} groups. Please leave one first.`);
    }
    const { id } = await make(rafi);
    expect((await join(tisha, (await invite(rafi, id)).code)).status).toBe(403);
  });
});
