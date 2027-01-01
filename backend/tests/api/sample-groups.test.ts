import type { Server } from "node:http";
import type { INestApplication } from "@nestjs/common";
import {
  chatsSchema, groupPageSchema, groupsSchema, projectSchema, projectsSchema, sampleAnswerSchema, samplesSchema, todoSchema, todosSchema, type Group,
} from "@life-pulse/shared";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MemoryAuthProvider } from "../../src/adapters/memory/auth-provider.ts";
import { createMemoryDatabase } from "../../src/adapters/memory/database.ts";
import { limits } from "../../src/limits/limits.ts";
import type { Database } from "../../src/ports/database.ts";
import { openBrowser, openPhone, refusalOf, type Device } from "../helpers/devices.ts";
import { idOf, makeGroup } from "../helpers/groups.ts";
import { read, say, texts } from "../helpers/messages.ts";
import { aPerson } from "../helpers/people.ts";
import { signedIn } from "../helpers/signed-in.ts";
import { startApp } from "../helpers/start-app.ts";

/** Ten minutes after midnight in Dhaka. */
const now = new Date("2027-01-31T18:10:00Z");

let app: INestApplication<Server>;
let database: Database;
let auth: MemoryAuthProvider;
let tisha: Device;
beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["Date"], now });
  [database, auth] = [createMemoryDatabase(), new MemoryAuthProvider()];
  app = await startApp({ database, auth });
  tisha = await signedIn(app, auth, "tisha");
});
afterEach(async () => {
  vi.useRealTimers();
  await app.close();
});

const groupsOf = async (device: Device) => groupsSchema.parse((await device.send("get", "/groups")).body).groups;
const samplesOf = async (device: Device, method: "get" | "post" | "delete" = "get") => samplesSchema.parse((await device.send(method, "/me/sample-data")).body);
const openVisit = async () => {
  const nadia = openBrowser(app);
  await nadia.send("post", "/demo", { timeZone: "Asia/Dhaka" });
  return nadia;
};
const ask = (device: Device, { id }: Pick<Group, "id">) => device.send("post", `/groups/${id}/sample-answer`);
const answerOf = async (device: Device, group: Pick<Group, "id">) => sampleAnswerSchema.parse((await ask(device, group)).body).message;
const later = (minutes: number) => vi.setSystemTime(Date.now() + minutes * 60_000);

describe("the sample groups", () => {
  it.each([
    ["a new account", () => signedIn(app, auth, "new", openPhone(app))],
    ["a demo visit", openVisit],
  ])("show a chat with everything, for %s", async (_name, arrive) => {
    const device = await arrive();
    const [trip, team] = await groupsOf(device);
    expect([trip!.name, trip!.members.length, team!.name, team!.members.length]).toEqual(["Cox's Bazar trip", 5, "Weekend Team", 4]);
    for (const group of [trip!, team!]) {
      expect([group.isSample, group.isOwner, ...group.members.slice(1).map(({ kind }) => kind === "sample")]).not.toContain(false);
      const { messages } = await read(device, group.id);
      // In their order, and none of them is from the future, also a moment after midnight.
      const times = messages.map(({ createdAt }) => createdAt);
      expect(times).toEqual([...times].sort());
      expect(new Date(times.at(-1)!).getTime()).toBeLessThan(now.getTime());
    }
    const { messages } = await read(device, trip!.id);
    expect(messages.find(({ kind }) => kind === "todo")?.todo).toMatchObject({ title: "Collect the money", isDone: false, assignee: { id: await idOf(device) } });
    expect(messages.some(({ replyTo }) => replyTo?.text.startsWith("Should we take"))).toBe(true);
    expect(messages.flatMap(({ reactions }) => reactions).length).toBeGreaterThan(1);
    const { chats } = chatsSchema.parse((await device.send("get", "/chats")).body);
    expect(chats.map(({ unread, last }) => [unread, last?.text])).toEqual([[2, "Yes please!"], [0, "The field is ours from 5 to 7 pm."]]);
  });

  it("have a to-do for the person, and never use the same rows as somebody else", async () => {
    const rafi = await signedIn(app, auth, "rafi");
    const { todos } = todosSchema.parse((await tisha.send("get", "/todos")).body);
    expect(todos.filter(({ assignee }) => assignee).map(({ title, isSample }) => [title, isSample])).toEqual([["Collect the money", true]]);
    const [mine, theirs] = [(await groupsOf(tisha))[0]!, (await groupsOf(rafi))[0]!];
    expect(mine.id).not.toBe(theirs.id);
    expect((await rafi.send("get", `/groups/${mine.id}`)).status).toBe(404);
    // The people are the same ones for everybody.
    expect(mine.members.slice(1)).toEqual(theirs.members.slice(1));
  });

  it("cannot be shared with a link in a real account, but in a demo they can", async () => {
    const [trip] = await groupsOf(tisha);
    expect(groupPageSchema.parse((await tisha.send("get", `/groups/${trip!.id}`)).body).canInvite).toBe(false);
    expect((await tisha.send("put", `/groups/${trip!.id}/invite`)).status).toBe(403);
    const nadia = await openVisit();
    expect((await nadia.send("put", `/groups/${(await groupsOf(nadia))[0]!.id}/invite`)).status).toBe(200);
  });

  it("take no place of the groups that somebody can have", async () => {
    const nadia = await openVisit();
    for (let count = 0; count < 5; count++) expect((await nadia.send("post", "/groups", { name: `Own ${count}` })).status).toBe(201);
    expect((await nadia.send("post", "/groups", { name: "One more" })).status).not.toBe(201);
  });

  it("go with the samples, also changed ones, and a project that somebody has brought comes back", async () => {
    const [trip] = await groupsOf(tisha);
    expect((await samplesOf(tisha)).changed).toBe(0);
    later(1);
    await say(tisha, trip!.id, "Mine");
    const own = projectSchema.parse((await tisha.send("post", "/projects", { name: "My own", groupId: trip!.id })).body);
    await tisha.send("post", "/todos", { title: "Mine too", projectId: own.id });
    expect(await samplesOf(tisha)).toMatchObject({ groups: 2, changed: 1 });
    const mine = await makeGroup(tisha);

    expect(await samplesOf(tisha, "delete")).toMatchObject({ groups: 0, projects: 0, todos: 0, changed: 0 });
    expect((await groupsOf(tisha)).map(({ id }) => id)).toEqual([mine]);
    expect(projectsSchema.parse((await tisha.send("get", "/projects")).body).projects).toMatchObject([{ name: "My own", group: null, todoCount: 1 }]);
    expect(await samplesOf(tisha, "post")).toMatchObject({ groups: 2, changed: 0 });
  });

  it("come to an older account with the button, and only they when all else is there", async () => {
    auth.addLogin("old@example.com", "right password 1", true);
    const { subject } = (await auth.findLogin("old@example.com"))!;
    await database.repositories.users.create(aPerson({ authSubject: subject, email: "old@example.com" }));
    const old = await signedIn(app, auth, "old");
    expect(await groupsOf(old)).toEqual([]);
    await samplesOf(old, "post");
    for (const { id } of await groupsOf(old)) await old.send("delete", `/groups/${id}`);
    const before = await samplesOf(old);
    expect(before.groups).toBe(0);
    expect(await samplesOf(old, "post")).toEqual({ ...before, groups: 2 });
  });

  it("are deleted when the person leaves, because no sample person can be the owner", async () => {
    const [trip] = await groupsOf(tisha);
    expect((await tisha.send("post", `/groups/${trip!.id}/leave`, {})).body).toEqual({ isDeleted: true });
    expect(await groupsOf(tisha)).toHaveLength(1);
  });
});

describe("the ready-made answers", () => {
  let trip: Group;
  beforeEach(async () => void (trip = (await groupsOf(tisha))[0]!));

  it("come once for each message of a person, from a sample person, also when two devices ask", async () => {
    expect(await answerOf(tisha, trip)).toBeNull();
    later(1);
    await say(tisha, trip.id, "Who brings the camera?");
    const answers = await Promise.all([answerOf(tisha, trip), answerOf(tisha, trip)]);
    const [answer, ...others] = answers.filter((one) => one !== null);
    expect(others).toEqual([]);
    expect(answer).toMatchObject({ kind: "text", author: { kind: "sample" } });
    expect((await read(tisha, trip.id)).messages.at(-1)).toEqual(answer);
    expect(await answerOf(tisha, trip)).toBeNull();
    // They have seen the message, so the page says so.
    const { reads } = (await tisha.send("post", `/groups/${trip.id}/seen`)).body as { reads: { number: number }[] };
    expect(reads.map(({ number }) => number)).toEqual([answer!.number - 1, ...Array.from({ length: 4 }, () => answer!.number)]);
  });

  it("fit to what was written", async () => {
    const answers: string[] = [];
    for (const text of ["Hello all", "সালাম", "Thanks!", "ধন্যবাদ", "Is it far?", "I have packed everything"]) {
      await say(tisha, trip.id, text);
      answers.push((await answerOf(tisha, trip))!.text);
    }
    expect(answers.slice(2, 4)).toEqual(["You are welcome!", "You are welcome!"]);
    for (const text of answers.slice(0, 2)) expect(text).toMatch(/^(Hi|Hello)!/);
    const added = await tisha.send("post", "/todos", { title: "Buy tickets", projectId: projectsSchema.parse((await tisha.send("get", "/projects")).body).projects.find(({ group }) => group?.id === trip.id)!.id });
    await say(tisha, trip.id, "", { todoId: todoSchema.parse(added.body).id });
    expect((await answerOf(tisha, trip))!.text).toMatch(/^I have seen it/);
  });

  it("do not come in a normal group, after a deleted message, or for a stranger", async () => {
    const rafi = await signedIn(app, auth, "rafi");
    const mine = await makeGroup(tisha);
    await say(tisha, mine, "Hello");
    expect((await ask(tisha, { id: mine })).status).toBe(403);
    expect((await ask(rafi, trip)).status).toBe(404);
    const { id } = await say(tisha, trip.id, "Hello");
    await tisha.send("delete", `/groups/${trip.id}/messages/${id}`);
    expect(await answerOf(tisha, trip)).toBeNull();
  });

  it("count for the limit of the demo visit, and at the limit nothing is lost", async () => {
    const nadia = await openVisit();
    const [group] = await groupsOf(nadia);
    for (let count = 0; count < limits.messagesOfVisit.max / 2; count++) {
      if (count % 50 === 0) later(2);
      await say(nadia, group!.id, `Message ${count}`);
      expect((await ask(nadia, group!)).status).toBe(200);
    }
    expect(refusalOf(await nadia.send("post", `/groups/${group!.id}/messages`, { text: "One more" })).code).toBe("too_many_requests");
    expect(texts(await read(nadia, group!.id)).at(-1)).not.toBe("One more");
  });
});
