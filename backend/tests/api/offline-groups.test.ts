import { mkdtemp, rm } from "node:fs/promises";
import type { Server } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { INestApplication } from "@nestjs/common";
import { addDays, dayIn, groupPageSchema, inviteSchema, newId, projectAnswer, projectsAnswer, todosAnswer, type ChangeKind, type InputOf, type Profile, type Viewer } from "@life-pulse/shared";
import type { Kysely } from "kysely";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { MemoryAuthProvider } from "../../src/adapters/memory/auth-provider.ts";
import { createMemoryDatabase } from "../../src/adapters/memory/database.ts";
import { createPostgresDatabase } from "../../src/adapters/postgres/database.ts";
import { migrateToLatest } from "../../src/adapters/postgres/migrator.ts";
import type { Tables } from "../../src/adapters/postgres/schema.ts";
import type { Database } from "../../src/ports/database.ts";
import { createPgliteKysely, emptyAllTables } from "../helpers/databases.ts";
import { openPhone, type Device } from "../helpers/devices.ts";
import { makeGroup } from "../helpers/groups.ts";
import { dice, expectSamePages, timeZone, type Dice } from "../helpers/random-life.ts";
import { RealPhone } from "../helpers/real-phone.ts";
import { signedIn } from "../helpers/signed-in.ts";
import { startApp } from "../helpers/start-app.ts";

// The things of a group on phones without internet: the real code of the app with the real API.

interface Person {
  web: Device;
  phone: RealPhone;
  id: string;
}
let app: INestApplication<Server>;
let auth: MemoryAuthProvider;
let folder: string;
let people: [Person, Person, Person];

async function open(database: Database) {
  auth = new MemoryAuthProvider();
  app = await startApp({ database, auth });
  folder = await mkdtemp(join(tmpdir(), "phone-"));
  const made: Person[] = [];
  for (const name of ["Tisha", "Rafi", "Nadia"]) {
    const web = await signedIn(app, auth, name.toLowerCase());
    await web.send("delete", "/me/sample-data");
    await web.send("patch", "/me", { name });
    const { profile } = (await web.send("get", "/session")).body as { profile: Profile };
    made.push({ web, phone: new RealPhone(await signedIn(app, auth, name.toLowerCase(), openPhone(app)), join(folder, name), profile), id: profile.id });
  }
  people = made as [Person, Person, Person];
}
async function close() {
  for (const { phone } of people) phone.close();
  vi.useRealTimers();
  await app.close();
  await rm(folder, { recursive: true });
}
const syncAll = async () => {
  for (const { phone } of [...people, ...people]) await phone.loop.now();
};
const wait = (milliseconds: number) => vi.setSystemTime(Date.now() + milliseconds);

describe("a group on phones without internet", () => {
  let [tisha, rafi, nadia] = [] as unknown as [Person, Person, Person];
  let group: string;
  /** Rafi has shared it, and it has one to-do for Nadia. */
  let trip: string;
  let tent: string;
  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ["Date"], now: new Date("2027-01-27T04:00:00Z") });
    await open(createMemoryDatabase());
    [tisha, rafi, nadia] = people;
    group = await makeGroup(tisha.web, rafi.web, nadia.web);
    await syncAll();
    trip = rafi.phone.do("project.add", { name: "Trip", groupId: group });
    tent = rafi.phone.do("todo.add", { title: "Tent", projectId: trip, assigneeId: nadia.id, dueDay: "2027-01-27" });
    await syncAll();
  });
  afterEach(close);

  const viewer = (): Viewer => ({ timeZone, currency: "BDT", now: new Date() });
  const pageOf = ({ phone }: Person, id = trip) => projectAnswer(phone.shown, viewer(), id);
  const listOf = ({ phone }: Person) => todosAnswer(phone.shown, viewer()).todos.map(({ title }) => title);
  const projectsOf = ({ phone }: Person) => projectsAnswer(phone.shown).projects.map(({ name }) => name);
  const expectSame = async () => {
    for (const { phone, web } of people) {
      expect(phone.file.saved()).toEqual(phone.shown);
      await expectSamePages(phone, web);
    }
  };

  it("is there with everybody and everything after a restart", async () => {
    nadia.phone.internet = "off";
    nadia.phone.restart();
    expect(listOf(nadia)).toEqual(["Tent"]);
    expect([listOf(tisha), listOf(rafi)]).toEqual([[], []]);
    expect(pageOf(nadia)).toMatchObject({ project: { group: { name: "Weekend Team" }, sharedBy: { name: "Rafi" }, canDelete: false }, todos: [{ assignee: { name: "Nadia" } }] });
    expect(nadia.phone.shown.groups.get(group)).toMatchObject({ isOwner: false, myId: nadia.id });
    expect(nadia.phone.shown.groups.get(group)!.members.map(({ name }) => name).sort()).toEqual(["Nadia", "Rafi", "Tisha"]);
    nadia.phone.internet = "on";
    await expectSame();
  });

  it("asks for nothing again that it has", async () => {
    nadia.phone.asked = [];
    await nadia.phone.loop.now();
    await nadia.phone.loop.now();
    const { cursor, groups } = nadia.phone.asked.at(-1)!;
    const answer = (await nadia.phone.device.send("post", "/sync", { sentAt: new Date().toISOString(), cursor, groups })).body as object;
    expect(answer).toMatchObject({ groups: [{ id: group, row: null, isWhole: false, rows: { projects: [], todos: [] }, deleted: [] }], hasMore: false });
  });

  it("takes what two people have done without internet, and each part counts", async () => {
    nadia.phone.do("todo.done", { isDone: true }, tent);
    wait(60_000);
    tisha.phone.do("todo.change", { title: "Two tents" }, tent);
    tisha.phone.do("todo.add", { title: "Map", projectId: trip, assigneeId: rafi.id });
    expect(pageOf(nadia)!.todos[0]).toMatchObject({ completedBy: { name: "Nadia" } });
    await syncAll();
    expect(pageOf(rafi)!.todos.map(({ title, completedBy }) => [title, completedBy?.name]).sort()).toEqual([["Map", undefined], ["Two tents", "Nadia"]]);
    expect(listOf(rafi)).toEqual(["Map"]);
    await expectSame();
  });

  it("goes back to somebody who has left, with what still waits on their phone", async () => {
    await rafi.web.send("post", `/groups/${group}/leave`, {});
    // The phone of Rafi does not know it yet, and those of the others do not know what comes.
    rafi.phone.do("todo.change", { title: "Big tent" }, tent);
    const late = rafi.phone.do("todo.add", { title: "From the train", projectId: trip });
    await rafi.phone.loop.now();
    expect([projectsOf(rafi), rafi.phone.shown.groups.size]).toEqual([[], 0]);
    // The to-do that was added too late is not lost. It is a private one now.
    expect(listOf(rafi)).toEqual(["From the train"]);
    expect(rafi.phone.shown.todos.get(late)).toMatchObject({ groupId: null, projectId: null });

    nadia.phone.do("todo.add", { title: "From Nadia", projectId: trip });
    await syncAll();
    nadia.phone.do("todo.done", { isDone: true }, tent);
    const lost = nadia.phone.do("todo.add", { title: "Too late", projectId: trip });
    await tisha.web.send("delete", `/projects/${trip}/group`);
    await syncAll();
    expect([projectsOf(tisha), projectsOf(nadia), projectsOf(rafi)]).toEqual([[], [], ["Trip"]]);
    expect(pageOf(rafi)).toMatchObject({ project: { group: null, sharedBy: null, canDelete: true } });
    expect(pageOf(rafi)!.todos.map(({ title }) => title).sort()).toEqual(["From Nadia", "Tent"]);
    expect(nadia.phone.shown.todos.get(lost)).toMatchObject({ title: "Too late", groupId: null, projectId: null });
    expect(people.flatMap(({ phone }) => phone.notSaved)).toEqual([]);
    await expectSame();
  });

  it("comes into the file of an older app, which knows nothing of groups", async () => {
    const own = nadia.phone.do("project.add", { name: "Garden" });
    const rose = nadia.phone.do("todo.add", { title: "Rose", projectId: own });
    await nadia.phone.loop.now();
    nadia.phone.sql.run("delete from saved where kind = 'groups' or json_extract(row, '$.groupId') is not null");
    nadia.phone.sql.run("update saved set row = json_remove(row, '$.groupId', '$.sharedBy', '$.addedBy', '$.assigneeId', '$.completedBy')");
    nadia.phone.restart();
    expect([listOf(nadia), projectsOf(nadia), nadia.phone.shown.groups.size]).toEqual([["Rose"], ["Garden"], 0]);
    await nadia.web.send("delete", `/todos/${rose}`);
    await nadia.phone.loop.now();
    expect([listOf(nadia), projectsOf(nadia).sort(), nadia.phone.shown.groups.size]).toEqual([["Tent"], ["Garden", "Trip"], 1]);
    await nadia.web.send("put", `/projects/${own}/group`, { groupId: group });
    await syncAll();
    await expectSame();
  });

  it("has a repeating to-do only once, when it is shared or goes back while a tick is taken back without internet", async () => {
    const open = ({ phone }: Person) => [...phone.shown.todos.values()].filter(({ title, repeat, completedAt }) => title === "Water" && repeat && !completedAt).map(({ id }) => id);
    const garden = rafi.phone.do("project.add", { name: "Garden" });
    const first = rafi.phone.do("todo.add", { title: "Water", projectId: garden, dueDay: "2027-01-27", repeat: { every: "day", until: null } });
    rafi.phone.do("todo.done", { isDone: true }, first);
    const [next] = open(rafi);
    rafi.phone.do("todo.change", { projectId: null }, next);
    await syncAll();
    await rafi.web.send("put", `/projects/${garden}/group`, { groupId: group });
    // This phone does not know yet that it is shared.
    rafi.phone.do("todo.done", { isDone: false }, first);
    await syncAll();
    expect(open(rafi)).toEqual([next]);
    await expectSame();

    rafi.phone.do("todo.change", { projectId: garden }, next);
    rafi.phone.do("todo.done", { isDone: true }, next);
    await syncAll();
    const [third] = open(nadia);
    nadia.phone.do("todo.change", { projectId: trip }, third);
    await syncAll();
    await tisha.web.send("delete", `/projects/${garden}/group`);
    rafi.phone.do("todo.done", { isDone: false }, next);
    await syncAll();
    expect([open(rafi), open(nadia)]).toEqual([[third], [third]]);
    await expectSame();
  });

  it("disappears with its projects when somebody is removed or the group is deleted", async () => {
    await tisha.web.send("delete", `/groups/${group}/members/${nadia.id}`);
    await nadia.phone.loop.now();
    expect([projectsOf(nadia), listOf(nadia), nadia.phone.shown.groups.size]).toEqual([[], [], 0]);
    nadia.phone.restart();
    expect(nadia.phone.shown.todos.size).toBe(0);
    await tisha.web.send("delete", `/groups/${group}`);
    await syncAll();
    expect([projectsOf(tisha), projectsOf(rafi)]).toEqual([[], ["Trip"]]);
    await expectSame();
  });

  it("knows the rules by itself", () => {
    expect(() => nadia.phone.do("todo.remove", {}, tent)).toThrow("Only who has added this to-do and the owner of the group can delete it.");
    expect(() => nadia.phone.do("project.remove", { todos: "delete" }, trip)).toThrow("Only who has shared this project can delete it.");
    expect(() => rafi.phone.do("project.remove", { todos: "keep" }, trip)).toThrow("A project of a group is deleted together with its to-dos.");
    rafi.phone.do("project.remove", { todos: "delete" }, trip);
    expect(rafi.phone.shown.todos.size).toBe(0);
  });

  it("an app from before groups gets only what is private, and its late changes still count", async () => {
    const own = nadia.phone.do("todo.add", { title: "Own" });
    await nadia.phone.loop.now();
    const ask = async (body: object) => (await nadia.phone.device.send("post", "/sync", { sentAt: new Date().toISOString(), cursor: null, ...body })).body as object;
    const answer = await ask({});
    expect(answer).not.toHaveProperty("groups");
    expect(answer).toMatchObject({ rows: { projects: [], todos: [{ id: own }] } });

    // Rafi has an old app: the project was private when he made the change, and is shared when it arrives.
    const private1 = rafi.phone.do("project.add", { name: "Garden" });
    const rose = rafi.phone.do("todo.add", { title: "Rose", projectId: private1 });
    await rafi.phone.loop.now();
    await rafi.web.send("put", `/projects/${private1}/group`, { groupId: group });
    rafi.phone.do("todo.change", { title: "Two roses" }, rose);
    await syncAll();
    expect(pageOf(tisha, private1)!.todos.map(({ title }) => title)).toEqual(["Two roses"]);
    await expectSame();
  });

  it("comes in parts when it is long", async () => {
    const titles = Array.from({ length: 700 }, (_, count) => `Number ${count}`);
    for (const title of titles.slice(0, 250)) tisha.phone.do("todo.add", { title, projectId: trip });
    for (const title of titles.slice(250, 500)) rafi.phone.do("todo.add", { title, projectId: trip });
    for (const title of titles.slice(500)) nadia.phone.do("todo.add", { title, projectId: trip });
    const second = await makeGroup(nadia.web, tisha.web);
    for (const { phone } of people) await phone.loop.now();
    wait(60_000);
    const fresh = new RealPhone(await signedIn(app, auth, "tisha", openPhone(app)), join(folder, "fresh"), tisha.phone.profile);
    await fresh.loop.now();
    expect(fresh.asked.length).toBeGreaterThan(2);
    expect(projectAnswer(fresh.shown, viewer(), trip)!.todos).toHaveLength(701);
    expect([...fresh.shown.groups.keys()].sort()).toEqual([group, second].sort());
    expect(fresh.file.saved()).toEqual(fresh.shown);
    fresh.close();
  }, 30_000);
});

describe.each(["memory", "Postgres"])("three people with groups, with the database in %s", (kind) => {
  let db: Kysely<Tables>;
  beforeAll(async () => {
    if (kind === "memory") return;
    db = createPgliteKysely();
    await migrateToLatest(db);
  });
  afterAll(() => db?.destroy());
  afterEach(close);

  it.each([1, 2, 3, 4, 5])("see the same as the API after everything that they do, life %i", { timeout: 60_000 }, async (seed) => {
    const random = dice(seed * 7907);
    vi.useFakeTimers({ toFake: ["Date"], now: new Date("2027-01-27T04:00:00Z") });
    if (kind === "Postgres") await emptyAllTables(db);
    await open(kind === "memory" ? createMemoryDatabase() : { ...createPostgresDatabase(db), close: () => Promise.resolve() });
    await makeGroup(people[0].web, people[1].web, people[2].web);
    await makeGroup(people[1].web, people[0].web);
    await syncAll();

    for (let round = 0; round < 12; round += 1) {
      // One phone alone: what it shows before is what the API makes out of it.
      const alone = random.one(people);
      for (let count = 0; count < 10; count += 1) doSomething(alone);
      const { shown } = alone.phone;
      await alone.phone.loop.now();
      expect(alone.phone.notSaved).toEqual([]);
      expect(alone.phone.file.saved()).toEqual(shown);

      // All at once, and the groups change in the middle of it.
      for (let count = 0; count < 15; count += 1) {
        doSomething(random.one(people));
        if (random.chance(0.15)) random.one(people).phone.restart();
        if (random.chance(0.2)) await random.one(people).phone.loop.now();
        if (random.chance(0.25)) await changeGroups(random);
      }
      await syncAll();
      for (const { phone, web } of people) {
        expect(phone.waiting).toBe(0);
        for (const one of phone.notSaved) phone.plans.forget(one);
        expect(phone.file.saved()).toEqual(phone.shown);
        await expectSamePages(phone, web);
      }
    }

    function doSomething({ phone }: Person) {
      const change = somethingToDo(random, phone);
      try {
        if (change) phone.do(change.kind, change.input, change.rowId);
      } catch (error) {
        // The phone knows the rules, and says no by itself.
        expect(error).toHaveProperty("name", "ApiError");
      }
      wait(1000 + random.upTo(random.chance(0.1) ? 10 * 60 * 60_000 : 10 * 60_000));
    }
  });
});

/** Something that needs internet. Most of the time it fits, and when not, the API says no. */
async function changeGroups({ one, chance }: Dice) {
  const [person, other] = [one(people), one(people)];
  const groups = ((await person.web.send("get", "/groups")).body as { groups: { id: string; isOwner: boolean }[] }).groups;
  const group = groups.length > 0 ? one(groups) : null;
  const projects = ((await person.web.send("get", "/projects")).body as { projects: { id: string }[] }).projects;
  const project = projects.length > 0 ? one(projects).id : null;
  const answer = await one([
    () => group && project && person.web.send("put", `/projects/${project}/group`, { groupId: group.id }),
    () => group && project && person.web.send("put", `/projects/${project}/group`, { groupId: group.id }),
    () => project && person.web.send("delete", `/projects/${project}/group`),
    () => group && chance(0.5) && person.web.send("post", `/groups/${group.id}/leave`, { newOwnerId: other.id }),
    () => group && chance(0.3) && person.web.send("delete", `/groups/${group.id}`),
    () => group && person.web.send("delete", `/groups/${group.id}/members/${other.id}`),
    () => group && person.web.send("delete", `/groups/${group.id}/removed/${other.id}`),
    async () => {
      if (!group) return groupPageSchema.parse((await person.web.send("post", "/groups", { name: "New" })).body) && null;
      const invite = inviteSchema.parse((await person.web.send("put", `/groups/${group.id}/invite`)).body);
      return other.web.send("post", "/invites/join", { code: invite.code });
    },
  ])();
  if (answer) expect(answer.status).toBeLessThan(500);
}

const words = ["Milk", "Rent", "Walk", "Shop", "Trip", "Read"];

/** Something with to-dos and projects. `null` when there is nothing for it. */
function somethingToDo({ one, upTo, chance }: Dice, phone: RealPhone) {
  const { todos, projects, groups } = phone.shown;
  const some = <Row>(from: Map<string, Row>) => (from.size === 0 ? null : one([...from.values()]));
  const [todo, project, group] = [some(todos), chance(0.2) ? null : some(projects), chance(0.3) ? null : some(groups)];
  const members = [...groups.values()].flatMap((each) => each.members.map(({ id }) => id));
  const assigneeId = members.length === 0 || chance(0.3) ? null : one(members);
  const dueDay = chance(0.3) ? null : addDays(dayIn(timeZone, new Date()), upTo(12) - 4);
  const due = { dueDay, ...(dueDay && { repeat: one([null, null, { every: "day", until: null } as const]) }) };
  const to = <Kind extends ChangeKind>(kind: Kind, rowId: string, input: InputOf<Kind>) => ({ kind, rowId, input });
  return one([
    () => to("project.add", newId(), { name: one(words), groupId: group?.id }),
    () => project && to("project.change", project.id, one([{ name: one(words) }, { isFinished: chance(0.5) }, { deadline: dueDay }])),
    () => project && chance(0.3) && to("project.remove", project.id, { todos: one(["keep", "delete"] as const) }),
    () => to("todo.add", newId(), { title: one(words), ...due, projectId: project?.id ?? null, assigneeId }),
    () => to("todo.add", newId(), { title: one(words), ...due, projectId: project?.id ?? null, steps: [{ title: one(words) }] }),
    () => todo && to("todo.change", todo.id, { title: one(words), ...due }),
    () => todo && to("todo.change", todo.id, { projectId: project?.id ?? null }),
    () => todo && to("todo.change", todo.id, { projectId: project?.id ?? null, assigneeId }),
    () => todo && to("todo.change", todo.id, { assigneeId }),
    () => todo && to("todo.done", todo.id, { isDone: true }),
    () => todo && to("todo.done", todo.id, { isDone: chance(0.6) }),
    () => todo?.steps[0] && to("todo.step", todo.id, { stepId: todo.steps[0].id, isDone: chance(0.6) }),
    () => todo && chance(0.4) && to("todo.remove", todo.id, {}),
  ])();
}
