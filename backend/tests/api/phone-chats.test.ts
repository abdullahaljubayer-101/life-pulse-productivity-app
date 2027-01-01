import { writeFileSync } from "node:fs";
import { mkdtemp, rm } from "node:fs/promises";
import type { Server } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { INestApplication } from "@nestjs/common";
import { PhoneFile, chatsSchema, isBrokenFile, newId, rescue, type Profile, type SavedChat, type WaitingMessage } from "@life-pulse/shared";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MemoryAuthProvider } from "../../src/adapters/memory/auth-provider.ts";
import { createMemoryDatabase } from "../../src/adapters/memory/database.ts";
import { openPhone, type Device } from "../helpers/devices.ts";
import { idOf, makeGroup } from "../helpers/groups.ts";
import { read, say, texts } from "../helpers/messages.ts";
import { phoneSql } from "../helpers/phone-sql.ts";
import { RealPhone } from "../helpers/real-phone.ts";
import { signedIn } from "../helpers/signed-in.ts";
import { startApp } from "../helpers/start-app.ts";

// The chats on a phone that is not always online: the real code of the app with the real API.

let app: INestApplication<Server>;
let auth: MemoryAuthProvider;
let folder: string;
let rafi: Device;
let phone: RealPhone;
let group: string;

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["Date"], now: new Date("2027-01-31T12:00:00Z") });
  folder = await mkdtemp(join(tmpdir(), "phone-"));
  auth = new MemoryAuthProvider();
  app = await startApp({ database: createMemoryDatabase(), auth });
  const tisha = await signedIn(app, auth, "tisha", openPhone(app));
  rafi = await signedIn(app, auth, "rafi");
  await rafi.send("patch", "/me", { name: "Rafi" });
  group = await makeGroup(tisha, rafi);
  const { profile } = (await tisha.send("get", "/session")).body as { profile: Profile };
  phone = new RealPhone(tisha, join(folder, "file"), profile);
});
afterEach(async () => {
  phone.close();
  vi.useRealTimers();
  await app.close();
  await rm(folder, { recursive: true });
});

const later = (seconds = 60) => vi.setSystemTime(Date.now() + seconds * 1000);
const sync = async () => {
  later();
  await phone.loop.now();
};
const stateOf = (id = group) => phone.chats.room(id).getState();
const shown = (id = group) => stateOf(id).messages.flatMap(({ kind, text }) => (kind === "text" ? [text] : []));
const waiting = (id = group) => stateOf(id).waiting.map(({ text }) => text);
const chatOf = (id = group) => phone.chats.getState().chats.find(({ groupId }) => groupId === id);
/** Writes on the phone, and lets the first try end. */
async function write(text: string, id = group) {
  phone.chats.room(id).send({ text });
  await phone.chats.room(id).sendWaiting().catch(() => undefined);
}
const onTheServer = async (id = group) => texts(await read(rafi, id));

describe("the chats on a phone", () => {
  it("can be read without internet, the newest 50 of each group", async () => {
    const other = await makeGroup(rafi, phone.device);
    for (let number = 1; number <= 60; number++) await say(rafi, group, `m${number}`);
    await say(rafi, other, "Here too");
    await sync();
    phone.internet = "off";
    phone.restart();
    expect([shown().length, shown()[0], shown().at(-1), stateOf().hasOlder, shown(other)]).toEqual([50, "m11", "m60", true, ["Here too"]]);
    expect([chatOf()!.unread, chatOf()!.last?.text, chatOf(other)!.unread]).toEqual([60, "m60", 1]);
  });

  it("ask only for the groups where something has happened", async () => {
    const other = await makeGroup(rafi, phone.device);
    await sync();
    phone.askedForChats = [];
    await say(rafi, other, "News");
    await sync();
    expect(phone.askedForChats).toEqual(["GET /chats", expect.stringMatching(`^GET /groups/${other}/messages\\?since=`)]);
    // A tap on a to-do asks for the plans again, and not for the chats.
    phone.askedForChats = [];
    later(3);
    await phone.loop.now();
    expect(phone.askedForChats).toEqual([]);
  });

  it("keep what somebody writes without internet, also when the app is closed, and send it once and in order", async () => {
    const other = await makeGroup(rafi, phone.device);
    await sync();
    phone.internet = "off";
    await write("one");
    await write("two");
    await write("over there", other);
    phone.restart();
    expect([waiting(), waiting(other), phone.chats.getState().unsentCount]).toEqual([["one", "two"], ["over there"], 3]);
    phone.internet = "stops before the answer";
    await expect(sync()).rejects.toMatchObject({ code: "no_connection" });
    expect(waiting()).toEqual(["one", "two"]);
    phone.restart();
    phone.internet = "on";
    await sync();
    expect([await onTheServer(), await onTheServer(other)]).toEqual([["one", "two"], ["over there"]]);
    expect([waiting(), waiting(other), phone.chats.getState().unsentCount, shown()]).toEqual([[], [], 0, ["one", "two"]]);
  });

  it("show what the API does not take, and keep it until the person decides", async () => {
    await sync();
    await write("x".repeat(1001));
    await write("short");
    phone.restart();
    expect(stateOf().waiting).toMatchObject([{ problem: "A message can have 1000 letters." }]);
    await sync();
    expect([await onTheServer(), phone.chats.getState().unsentCount]).toEqual([["short"], 1]);
    phone.chats.room(group).forget(stateOf().waiting[0]!.id);
    phone.restart();
    expect(phone.chats.getState().unsentCount).toBe(0);
  });

  it("tell later what was read without internet", async () => {
    await say(rafi, group, "Hello");
    await sync();
    expect(chatOf()!.unread).toBe(1);
    phone.internet = "off";
    await phone.chats.room(group).read();
    expect(chatOf()!.unread).toBe(0);
    phone.restart();
    expect(chatOf()!.unread).toBe(0);
    phone.internet = "on";
    await sync();
    const { chats } = chatsSchema.parse((await phone.device.send("get", "/chats")).body);
    expect([chats.find(({ groupId }) => groupId === group)!.unread, chatOf()!.unread]).toEqual([0, 0]);
  });

  it("are gone from the phone with the group, and nothing is sent there any more", async () => {
    await say(rafi, group, "Secret");
    await sync();
    const { ownerId } = await rafi.send("get", `/groups/${group}`).then(({ body }: { body: { group: { members: { id: string; isOwner: boolean }[] } } }) => ({ ownerId: body.group.members.find(({ isOwner }) => isOwner)!.id }));
    expect(ownerId).toBe(await idOf(phone.device));
    await phone.device.send("post", `/groups/${group}/leave`, { newOwnerId: await idOf(rafi) });
    phone.internet = "off";
    await write("Too late");
    phone.internet = "on";
    await sync();
    phone.restart();
    expect([...phone.file.chats(), ...phone.chats.getState().chats].filter(({ groupId }) => groupId === group)).toEqual([]);
    expect(phone.chats.getState().unsentCount).toBe(0);
    expect(await onTheServer()).toEqual(["Secret"]);
  });
});

describe("the messages that wait in the file", () => {
  it("are all that stays after a login has ended, and wait for the same person", async () => {
    await say(rafi, group, "Secret");
    await sync();
    phone.internet = "off";
    await write("Mine");
    expect(phone.file.countUnsent()).toBe(1);
    phone.file.forgetAllButUnsent();
    expect([phone.file.countUnsent(), phone.file.chatList(), JSON.stringify(phone.file.chats())]).toEqual([1, [], expect.not.stringContaining("Secret")]);
    phone.file.saveProfile(phone.profile);
    phone.restart();
    expect([waiting(), stateOf().isLoaded]).toEqual([["Mine"], false]);
    phone.internet = "on";
    await sync();
    expect([await onTheServer(), shown()]).toEqual([["Secret", "Mine"], ["Secret", "Mine"]]);
  });

  it("are taken out of a broken file", async () => {
    await sync();
    phone.internet = "off";
    await write("Mine");
    const rescued = rescue(phone.sql);
    const path = join(folder, "new");
    const file = new PhoneFile(phoneSql(path));
    file.takeOver(rescued);
    expect(file.chats()).toEqual([{ groupId: group, chat: { messages: [], change: 0, hasOlder: false, reads: [], waiting: [expect.objectContaining({ text: "Mine" }) as WaitingMessage] } satisfies SavedChat }]);
    file.close();
    writeFileSync(path, "not a database at all, and long enough to be read as one");
    expect(() => new PhoneFile(phoneSql(path))).toThrowError(expect.toSatisfy(isBrokenFile));
  });
});

describe("the people whom somebody has blocked, on a phone", () => {
  const person = async () => ({ id: await idOf(rafi), name: "Rafi" });
  const names = () => phone.chats.getState().blocked?.map(({ name }) => name);
  const blockedOnTheServer = async () => chatsSchema.parse((await phone.device.send("get", "/chats")).body).blocked.map(({ name }) => name);

  it("are hidden at once without internet, also after a restart, and the API hears of it later", async () => {
    await say(rafi, group, "Hello");
    expect(names()).toBeUndefined();
    await sync();
    expect([names(), chatOf()!.unread, chatOf()!.last?.text]).toEqual([[], 1, "Hello"]);
    phone.internet = "off";
    phone.chats.setBlocked(await person(), true);
    expect([names(), chatOf()!.unread, chatOf()!.last?.kind, phone.chats.getState().unsentCount]).toEqual([["Rafi"], 0, "notice", 1]);
    phone.restart();
    expect([names(), chatOf()!.unread, phone.file.countUnsent()]).toEqual([["Rafi"], 0, 1]);
    expect(await blockedOnTheServer()).toEqual([]);

    phone.internet = "on";
    await say(rafi, group, "Are you there?");
    await sync();
    expect([await blockedOnTheServer(), names(), phone.chats.getState().unsentCount, chatOf()!.unread]).toEqual([["Rafi"], ["Rafi"], 0, 0]);
  });

  it("can be taken back without internet, and then everything of them is there again", async () => {
    await say(rafi, group, "Hello");
    await sync();
    phone.chats.setBlocked(await person(), true);
    await sync();
    phone.internet = "off";
    phone.chats.setBlocked(await person(), false);
    expect([names(), chatOf()!.unread, chatOf()!.last?.text]).toEqual([[], 1, "Hello"]);
    phone.internet = "on";
    await sync();
    expect(await blockedOnTheServer()).toEqual([]);
  });

  it("are the ones that were chosen last, also when an answer got lost", async () => {
    await sync();
    phone.internet = "stops before the answer";
    phone.chats.setBlocked(await person(), true);
    await expect(sync()).rejects.toMatchObject({ code: "no_connection" });
    phone.internet = "off";
    phone.chats.setBlocked(await person(), false);
    phone.chats.setBlocked(await person(), true);
    phone.chats.setBlocked(await person(), false);
    expect(phone.chats.getState().unsentCount).toBe(1);
    phone.internet = "on";
    await sync();
    expect([await blockedOnTheServer(), names()]).toEqual([[], []]);
  });

  it("come from the other devices too, and a person who is not there any more holds nothing up", async () => {
    await phone.device.send("put", `/blocks/${await idOf(rafi)}`);
    await sync();
    expect(names()).toEqual(["Rafi"]);
    phone.chats.setBlocked({ id: newId(), name: "Gone" }, true);
    await sync();
    expect([names(), phone.chats.getState().unsentCount]).toEqual([["Rafi"], 0]);
  });

  it("still wait when the API says that this was too fast", async () => {
    await sync();
    phone.internet = "off";
    phone.chats.setBlocked(await person(), true);
    phone.internet = "on";
    later();
    for (let hits = 0; hits < 120; hits++) await phone.device.send("delete", `/blocks/${newId()}`);
    await expect(phone.loop.now()).rejects.toMatchObject({ code: "too_many_requests" });
    expect([names(), phone.chats.getState().unsentCount]).toEqual([["Rafi"], 1]);
    await sync();
    expect([await blockedOnTheServer(), phone.chats.getState().unsentCount]).toEqual([["Rafi"], 0]);
  });

  it("stay with what was not sent when the login ends, and nothing else of the chats does", async () => {
    await say(rafi, group, "Hello");
    await sync();
    phone.internet = "off";
    phone.chats.setBlocked(await person(), true);
    phone.file.forgetAllButUnsent();
    expect(phone.file.blocks()).toEqual({ blocked: null, waiting: [{ person: await person(), isBlocked: true }] });
    expect([phone.file.countUnsent(), phone.file.chatList(), rescue(phone.sql).blocks]).toEqual([1, [], [{ person: await person(), isBlocked: true }]]);
  });
});
