import { randomUUID } from "node:crypto";
import type { Server } from "node:http";
import type { INestApplication } from "@nestjs/common";
import { chatsSchema, messageSchema, projectSchema, todoSchema, type Message } from "@life-pulse/shared";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MemoryAuthProvider } from "../../src/adapters/memory/auth-provider.ts";
import { createMemoryDatabase } from "../../src/adapters/memory/database.ts";
import { limits } from "../../src/limits/limits.ts";
import type { Database } from "../../src/ports/database.ts";
import { openBrowser, openPhone, refusalOf, type Device } from "../helpers/devices.ts";
import { idOf, makeGroup } from "../helpers/groups.ts";
import { read, say, texts } from "../helpers/messages.ts";
import { minutesLater, noon } from "../helpers/people.ts";
import { signedIn } from "../helpers/signed-in.ts";
import { startApp } from "../helpers/start-app.ts";

let app: INestApplication<Server>;
let database: Database;
let auth: MemoryAuthProvider;
let [tisha, rafi, stranger]: Device[] = [];
let group: string;
beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["Date"], now: noon });
  [database, auth] = [createMemoryDatabase(), new MemoryAuthProvider()];
  app = await startApp({ database, auth });
  tisha = await signedIn(app, auth, "tisha");
  rafi = await signedIn(app, auth, "rafi", openPhone(app));
  stranger = await signedIn(app, auth, "stranger");
  for (const [device, name] of [[tisha, "Tisha"], [rafi, "Rafi"]] as const) await device.send("patch", "/me", { name });
  group = await makeGroup(tisha, rafi);
});
afterEach(async () => {
  vi.useRealTimers();
  await app.close();
});

const chatOf = async (device: Device, id = group) => chatsSchema.parse((await device.send("get", "/chats")).body).chats.find(({ groupId }) => groupId === id);
const notices = (messages: Message[]) => messages.flatMap(({ notice, author, text }) => (notice ? [[notice.kind, author?.name ?? null, notice.person?.name ?? text].join(" ").trim()] : []));
const change = (device: Device, method: "patch" | "put" | "delete", id: string, more = "", body?: object) => device.send(method, `/groups/${group}/messages/${id}${more}`, body);

describe("the chat of a group", () => {
  it("has the same messages for every member, in one order", async () => {
    await say(tisha!, group, "  Who comes on Friday? ");
    await say(rafi!, group, "Me!");
    const ofTisha = await read(tisha!, group);
    expect(texts(ofTisha)).toEqual(["Who comes on Friday?", "Me!"]);
    expect(await read(rafi!, group)).toEqual(ofTisha);
    expect(ofTisha.messages.at(-1)).toMatchObject({ author: { id: await idOf(rafi!), name: "Rafi", kind: "person" }, number: 4, change: 4 });
  });

  it("is not there for a stranger, whatever they try", async () => {
    const { id } = await say(tisha!, group, "Hello");
    const path = `/groups/${group}/messages`;
    const answers = [
      await stranger!.send("get", path),
      await stranger!.send("post", path, { text: "Hi" }),
      await stranger!.send("patch", `${path}/${id}`, { text: "Mine" }),
      await stranger!.send("delete", `${path}/${id}`),
      await stranger!.send("put", `${path}/${id}/reactions/👍`),
      await stranger!.send("put", `/groups/${group}/read`, { number: 1 }),
    ];
    expect(answers.map(({ status }) => status)).toEqual([404, 404, 404, 404, 404, 404]);
    expect((await openBrowser(app).send("get", path)).status).toBe(401);
    expect((await openBrowser(app).send("get", "/chats")).status).toBe(401);
    expect(texts(await read(tisha!, group))).toEqual(["Hello"]);
  });

  it("knows no message of another group, also not for somebody who is in both", async () => {
    const other = await makeGroup(tisha!, stranger!);
    const secret = await say(stranger!, other, "Secret");
    for (const answer of [await change(tisha!, "patch", secret.id, "", { text: "x" }), await change(tisha!, "delete", secret.id), await change(tisha!, "put", secret.id, "/reactions/👍")]) {
      expect(answer.status).toBe(404);
    }
    // The id is taken, and nobody learns where.
    expect(refusalOf(await rafi!.send("post", `/groups/${group}/messages`, { id: secret.id, text: "Hi" })).code).toBe("not_found");
    expect((await say(tisha!, group, "About that", { replyToId: secret.id })).replyTo).toBeNull();
    expect(texts(await read(stranger!, other))).toEqual(["Secret"]);
  });

  it("has a message once, also when the app sends it again", async () => {
    const id = randomUUID();
    const first = await say(rafi!, group, "Hi", { id });
    expect(await say(rafi!, group, "Hi", { id })).toEqual(first);
    expect(refusalOf(await tisha!.send("post", `/groups/${group}/messages`, { id, text: "Mine" })).code).toBe("not_found");
    expect(texts(await read(tisha!, group))).toEqual(["Hi"]);
  });

  it.each([[{}], [{ text: "  " }], [{ text: "x".repeat(1001) }], [{ text: "Hi", id: "1" }], [{ text: "Hi", replyToId: "1" }]])("refuses %o", async (body) => {
    expect((await tisha!.send("post", `/groups/${group}/messages`, body)).status).toBe(400);
  });

  it("is read in parts, and then only what has changed", async () => {
    for (let number = 1; number <= 55; number++) await say(number % 2 ? tisha! : rafi!, group, `m${number}`);
    const newest = await read(rafi!, group);
    expect([newest.messages.length, newest.messages[0]!.text, newest.messages.at(-1)!.text, newest.hasMore]).toEqual([50, "m6", "m55", true]);
    const before = await read(rafi!, group, `?before=${newest.messages[0]!.number}`);
    expect([texts(before), before.hasMore]).toEqual([["m1", "m2", "m3", "m4", "m5"], false]);

    expect(await read(rafi!, group, `?since=${newest.change}`)).toMatchObject({ messages: [], change: newest.change, hasMore: false });
    await change(tisha!, "patch", before.messages.find(({ text }) => text === "m1")!.id, "", { text: "first" });
    await say(tisha!, group, "last");
    const news = await read(rafi!, group, `?since=${newest.change}`);
    expect([texts(news), news.change]).toEqual([["first", "last"], newest.change + 2]);
    const all = await read(rafi!, group, "?since=0");
    expect([all.messages.length, all.hasMore]).toEqual([58, false]);
    expect((await rafi!.send("get", `/groups/${group}/messages?since=-1`)).status).toBe(400);
  });
});

describe("a message", () => {
  it("answers another one, and shows how that starts", async () => {
    const first = await say(tisha!, group, "a".repeat(300));
    const { replyTo } = await say(rafi!, group, "Long!", { replyToId: first.id });
    expect(replyTo).toEqual({ id: first.id, author: { id: await idOf(tisha!), name: "Tisha" }, text: "a".repeat(120), hasPhoto: false, isDeleted: false });
    const [notice] = (await read(tisha!, group)).messages;
    expect((await say(rafi!, group, "Nice", { replyToId: notice!.id })).replyTo).toBeNull();
  });

  it("can be changed by its author for 24 hours", async () => {
    const { id, number } = await say(rafi!, group, "Helo");
    expect(refusalOf(await change(tisha!, "patch", id, "", { text: "Mine" })).message).toBe("You can only change your own messages.");
    vi.setSystemTime(minutesLater(24 * 60 - 1));
    const edited = messageSchema.parse((await change(rafi!, "patch", id, "", { text: "Hello" })).body);
    expect(edited).toMatchObject({ text: "Hello", number, editedAt: minutesLater(24 * 60 - 1).toISOString() });
    vi.setSystemTime(minutesLater(24 * 60));
    expect(refusalOf(await change(rafi!, "patch", id, "", { text: "Hi" })).message).toBe("A message can be changed for 24 hours. You can still delete it.");
    expect((await change(rafi!, "patch", id, "", { text: " " })).status).toBe(400);
  });

  it("is deleted by its author at any time, or by the owner of the group, and only its place stays", async () => {
    const { id } = await say(rafi!, group, "Oops");
    const ofTisha = await say(tisha!, group, "Mine");
    expect(refusalOf(await change(rafi!, "delete", ofTisha.id)).code).toBe("not_allowed");
    vi.setSystemTime(minutesLater(60 * 24 * 90));
    rafi = await signedIn(app, auth, "rafi", openPhone(app));
    tisha = await signedIn(app, auth, "tisha");
    for (let round = 0; round < 2; round++) expect(messageSchema.parse((await change(rafi, "delete", id)).body)).toMatchObject({ isDeleted: true, text: "" });
    const other = await say(rafi, group, "Spam");
    expect((await change(tisha, "delete", other.id)).status).toBe(200);
    expect(texts(await read(rafi, group))).toEqual(["(deleted)", "Mine", "(deleted)"]);
    expect([(await change(rafi, "patch", id, "", { text: "Back" })).status, (await change(tisha, "put", id, "/reactions/👍")).status]).toEqual([404, 404]);
  });

  it("gets reactions, each person's only once", async () => {
    const { id } = await say(rafi!, group, "I have the tickets");
    for (const [device, emoji] of [[tisha, "👍"], [tisha, "👍"], [rafi, "👍"], [tisha, "🎉"]] as const) expect((await change(device!, "put", id, `/reactions/${emoji}`)).status).toBe(200);
    const [tishasId, rafisId] = [await idOf(tisha!), await idOf(rafi!)];
    expect((await read(rafi!, group)).messages.at(-1)!.reactions).toEqual([{ emoji: "👍", people: expect.arrayContaining([tishasId, rafisId]) as unknown }, { emoji: "🎉", people: [tishasId] }]);
    const left = messageSchema.parse((await change(tisha!, "delete", id, "/reactions/👍")).body);
    expect(left.reactions).toContainEqual({ emoji: "👍", people: [rafisId] });
    expect((await change(tisha!, "put", id, "/reactions/💩")).status).toBe(400);
  });
});

describe("new messages", () => {
  it("are counted for everybody else until they are read", async () => {
    await say(tisha!, group, "one");
    const two = await say(tisha!, group, "two");
    expect(await chatOf(rafi!)).toMatchObject({ unread: 2, last: { text: "two" } });
    expect(await chatOf(tisha!)).toMatchObject({ unread: 0 });
    expect(await chatOf(stranger!)).toBeUndefined();
    expect((await rafi!.send("put", `/groups/${group}/read`, { number: two.number - 1 })).status).toBe(204);
    expect(await chatOf(rafi!)).toMatchObject({ unread: 1, readNumber: two.number - 1 });
    // Never back, and never further than there is something.
    for (const number of [1, 99]) await rafi!.send("put", `/groups/${group}/read`, { number });
    expect(await chatOf(rafi!)).toMatchObject({ unread: 0, readNumber: two.number });
    await say(tisha!, group, "three");
    expect(await chatOf(rafi!)).toMatchObject({ unread: 1 });
  });

  it("are all read by whoever writes", async () => {
    await say(tisha!, group, "one");
    await say(rafi!, group, "two");
    expect(await chatOf(rafi!)).toMatchObject({ unread: 0 });
  });
});

describe("the app itself", () => {
  it("says who has come and gone, and what was shared", async () => {
    await tisha!.send("patch", `/groups/${group}`, { name: "Football" });
    await tisha!.send("patch", `/groups/${group}`, { name: "Football" });
    const { id } = projectSchema.parse((await rafi!.send("post", "/projects", { name: "Trip", groupId: group })).body);
    await tisha!.send("delete", `/projects/${id}/group`);
    await rafi!.send("put", `/projects/${id}/group`, { groupId: group });
    await tisha!.send("delete", `/groups/${group}/members/${await idOf(rafi!)}`);
    expect(notices((await read(tisha!, group)).messages)).toEqual([
      "made Tisha Weekend Team", "joined Rafi", "renamed Tisha Football", "shared Rafi Trip", "stopped Tisha Trip", "shared Rafi Trip", "removed Tisha Rafi",
    ]);
    const [notice] = (await read(tisha!, group)).messages;
    expect([(await change(tisha!, "delete", notice!.id)).status, (await change(tisha!, "patch", notice!.id, "", { text: "x" })).status, (await change(tisha!, "put", notice!.id, "/reactions/👍")).status]).toEqual([403, 403, 404]);
  });

  it("says who is the owner after somebody", async () => {
    await tisha!.send("post", `/groups/${group}/leave`, { newOwnerId: await idOf(rafi!) });
    expect(notices((await read(rafi!, group)).messages).slice(-2)).toEqual(["owner Tisha Rafi", "left Tisha"]);
    expect((await tisha!.send("get", `/groups/${group}/messages`)).status).toBe(404);
  });
});

describe("a to-do in the chat", () => {
  it("is a card that shows how it is now", async () => {
    const project = projectSchema.parse((await tisha!.send("post", "/projects", { name: "Trip", groupId: group })).body);
    const add = async (title: string, projectId: string | null) => todoSchema.parse((await tisha!.send("post", "/todos", { title, projectId })).body);
    const todo = await add("Buy the tickets", project.id);
    const card = await say(tisha!, group, "", { todoId: todo.id });
    expect(card).toMatchObject({ kind: "todo", todo: { id: todo.id, title: "Buy the tickets", isDone: false, assignee: null } });
    const { change: before } = await read(rafi!, group);
    await rafi!.send("put", `/todos/${todo.id}/done`, { isDone: true });
    expect((await read(rafi!, group, `?since=${before}`)).messages).toMatchObject([{ id: card.id, todo: { isDone: true } }]);
    await tisha!.send("delete", `/projects/${project.id}/group`);
    expect((await read(rafi!, group, `?since=${before + 1}`)).messages).toMatchObject([{ id: card.id, todo: null }, { notice: { kind: "stopped" } }]);

    const ownOne = await add("Secret", null);
    expect(refusalOf(await tisha!.send("post", `/groups/${group}/messages`, { todoId: ownOne.id })).fields).toEqual({ todoId: "This to-do is not in the group any more." });
  });
});

describe("somebody who is not in the group any more", () => {
  it.each(["is removed", "leaves"])("has no to-dos there, and an open chat hears of it, when somebody %s", async (how) => {
    const project = projectSchema.parse((await tisha!.send("post", "/projects", { name: "Trip", groupId: group })).body);
    const rafisId = await idOf(rafi!);
    const todo = todoSchema.parse((await tisha!.send("post", "/todos", { title: "Tickets", projectId: project.id, assigneeId: rafisId })).body);
    const card = await say(tisha!, group, "", { todoId: todo.id });
    expect(card.todo?.assignee?.name).toBe("Rafi");
    const { change: before } = await read(tisha!, group);
    await (how === "leaves" ? rafi!.send("post", `/groups/${group}/leave`, {}) : tisha!.send("delete", `/groups/${group}/members/${rafisId}`));
    expect((await read(tisha!, group, `?since=${before}`)).messages.find(({ id }) => id === card.id)?.todo?.assignee).toBeNull();
  });

  it("leaves the messages there, with the name", async () => {
    await say(rafi!, group, "Bye");
    await rafi!.send("post", `/groups/${group}/leave`, {});
    expect((await read(tisha!, group)).messages.find(({ text }) => text === "Bye")?.author?.name).toBe("Rafi");
  });

  it("takes the words along with the account, also from groups that were left before", async () => {
    const other = await makeGroup(tisha!, rafi!);
    const first = await say(rafi!, other, "In the other group");
    await say(tisha!, other, "Yes", { replyToId: first.id });
    await rafi!.send("post", `/groups/${other}/leave`, {});
    await say(rafi!, group, "My secret");
    const liked = await say(tisha!, group, "Who comes?");
    await rafi!.send("put", `/groups/${group}/messages/${liked.id}/reactions/${encodeURIComponent("👍")}`);
    const { change: before } = await read(tisha!, group);
    expect((await rafi!.send("post", "/me/delete", { password: "right password 1" })).status).toBe(200);
    for (const id of [group, other]) {
      const { messages } = await read(tisha!, id);
      expect(JSON.stringify(messages)).not.toMatch(/Rafi|secret|In the other/);
      expect(messages.some(({ isDeleted }) => isDeleted)).toBe(true);
    }
    expect((await read(tisha!, group, `?since=${before}`)).messages.find(({ id }) => id === liked.id)?.reactions).toEqual([]);
    // An open chat hears of it.
    expect((await read(tisha!, group, `?since=${before}`)).messages.map(({ isDeleted, notice }) => notice?.kind ?? isDeleted)).toEqual(expect.arrayContaining([true, "left"]));
  });
});

describe("the limits for messages", () => {
  it("stop somebody who writes too many, and a second try of the same message does not count", async () => {
    const saved = { ...limits.messagesOfPerson };
    Object.assign(limits.messagesOfPerson, { max: 2 });
    try {
      const id = randomUUID();
      for (let round = 0; round < 3; round++) await say(tisha!, group, "one", { id });
      await say(tisha!, group, "two");
      const refusal = refusalOf(await tisha!.send("post", `/groups/${group}/messages`, { text: "three" }));
      expect(refusal).toMatchObject({ code: "too_many_requests", message: expect.stringContaining("You have written very many messages today.") as unknown });
      await say(rafi!, group, "three");
    } finally {
      Object.assign(limits.messagesOfPerson, saved);
    }
  });
});
