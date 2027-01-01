import type { Server } from "node:http";
import type { INestApplication } from "@nestjs/common";
import {
  calendarSchema, categoriesSchema, exportSchema, groupRoom, homeSchema, newId, projectPageSchema, projectSchema, projectsSchema, searchSchema, stoppedSharingSchema,
  todoSchema, todosSchema, type Project, type Todo,
} from "@life-pulse/shared";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MemoryAuthProvider } from "../../src/adapters/memory/auth-provider.ts";
import { createMemoryDatabase } from "../../src/adapters/memory/database.ts";
import type { Database } from "../../src/ports/database.ts";
import { openBrowser, openPhone, refusalOf, type Device } from "../helpers/devices.ts";
import { idOf, makeGroup } from "../helpers/groups.ts";
import { say } from "../helpers/messages.ts";
import { aProject, aTodo } from "../helpers/todos.ts";
import { noon } from "../helpers/people.ts";
import { signedIn } from "../helpers/signed-in.ts";
import { startApp } from "../helpers/start-app.ts";

let app: INestApplication<Server>;
let database: Database;
let auth: MemoryAuthProvider;
/** Tisha is the owner of the group, and Rafi and Nadia are members. */
let [tisha, rafi, nadia, stranger] = [] as unknown as [Device, Device, Device, Device];
let group: string;
beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["Date"], now: noon });
  [database, auth] = [createMemoryDatabase(), new MemoryAuthProvider()];
  app = await startApp({ database, auth });
  for (const name of ["tisha", "rafi", "nadia", "stranger"]) {
    const device = await signedIn(app, auth, name, name === "rafi" ? openPhone(app) : openBrowser(app));
    await device.send("delete", "/me/sample-data");
    await device.send("patch", "/me", { name: name[0]!.toUpperCase() + name.slice(1) });
    if (name === "tisha") tisha = device;
    if (name === "rafi") rafi = device;
    if (name === "nadia") nadia = device;
    if (name === "stranger") stranger = device;
  }
  group = await makeGroup(tisha, rafi, nadia);
});
afterEach(async () => {
  vi.useRealTimers();
  await app.close();
});

const addProject = async (device: Device, input: object = {}): Promise<Project> =>
  projectSchema.parse((await device.send("post", "/projects", { name: "Trip", ...input })).body);
const share = (device: Device, id: string, groupId = group) => device.send("put", `/projects/${id}/group`, { groupId });
const stop = (device: Device, id: string) => device.send("delete", `/projects/${id}/group`);
const add = async (device: Device, input: object = {}): Promise<Todo> => todoSchema.parse((await device.send("post", "/todos", { title: "Buy milk", ...input })).body);
const change = (device: Device, id: string, input: object) => device.send("patch", `/todos/${id}`, input);
const page = async (device: Device, id: string) => projectPageSchema.parse((await device.send("get", `/projects/${id}`)).body);
const projectsOf = async (device: Device) => projectsSchema.parse((await device.send("get", "/projects")).body).projects;
const todosOf = async (device: Device) => todosSchema.parse((await device.send("get", "/todos")).body).todos;
const names = (things: { name: string }[]) => things.map(({ name }) => name).sort();
const titles = (things: { title: string }[]) => things.map(({ title }) => title).sort();
/** Rafi has shared a project with two to-dos. */
const rafisTrip = async () => {
  const project = await addProject(rafi);
  const [tent, map] = [await add(rafi, { title: "Buy a tent", projectId: project.id }), await add(rafi, { title: "Find the map", projectId: project.id })];
  expect((await share(rafi, project.id)).status).toBe(200);
  return { id: project.id, tent, map };
};

describe("a project that somebody shares", () => {
  it("is there for the whole group with its to-dos, and for nobody else", async () => {
    const { id } = await rafisTrip();
    for (const [device, canDelete, canStopSharing] of [[tisha, false, true], [rafi, true, true], [nadia, false, false]] as const) {
      expect(await projectsOf(device)).toMatchObject([{ id, group: { id: group, name: "Weekend Team" }, sharedBy: { name: "Rafi" }, todoCount: 2, canDelete, canStopSharing }]);
      expect(titles((await page(device, id)).todos)).toEqual(["Buy a tent", "Find the map"]);
    }
    expect(await projectsOf(stranger)).toEqual([]);
    expect((await stranger.send("get", `/projects/${id}`)).status).toBe(404);
  });

  it("can be made for the group at once", async () => {
    const project = await addProject(nadia, { groupId: group });
    expect(project).toMatchObject({ group: { id: group }, sharedBy: { name: "Nadia" }, canDelete: true });
    expect(names(await projectsOf(tisha))).toEqual(["Trip"]);
    expect(refusalOf(await stranger.send("post", "/projects", { name: "Mine", groupId: group })).fields).toEqual({ groupId: "This group is not here any more." });
  });

  it("never comes into a group by somebody who may not do that", async () => {
    const [mine, { id: shared }] = [await addProject(stranger), await rafisTrip()];
    expect((await share(stranger, mine.id)).status).toBe(400);
    expect((await share(stranger, shared)).status).toBe(404);
    expect((await share(tisha, mine.id)).status).toBe(404);
    const other = await makeGroup(nadia);
    expect(refusalOf(await share(nadia, shared, other)).message).toBe("This project belongs to another group. Please stop sharing it there first.");
    expect((await share(rafi, shared)).status).toBe(200);
  });

  it("has no categories, because each person has other ones", async () => {
    const { categories } = categoriesSchema.parse((await rafi.send("get", "/categories")).body);
    const project = await addProject(rafi);
    const todo = await add(rafi, { projectId: project.id, categoryId: categories[0]!.id });
    await share(rafi, project.id);
    expect(todoSchema.parse((await rafi.send("get", `/todos/${todo.id}`)).body).category).toBeNull();
    expect((await add(rafi, { projectId: project.id, categoryId: categories[0]!.id })).category).toBeNull();
    expect(((await change(rafi, todo.id, { categoryId: categories[0]!.id })).body as Todo).category).toBeNull();
  });

  it("stops when there is no room", async () => {
    await database.repositories.projects.add(Array.from({ length: groupRoom.projects - 1 }, () => aProject({ id: group })));
    const [first, second] = [await addProject(rafi), await addProject(rafi)];
    expect((await share(rafi, first.id)).status).toBe(200);
    for (const answer of [await share(rafi, second.id), await rafi.send("post", "/projects", { name: "x", groupId: group })]) {
      expect(refusalOf(answer).message).toBe("A group has room for 20 projects. Please delete an old one first.");
    }
    await database.repositories.todos.add(Array.from({ length: groupRoom.todos - 1 }, () => aTodo({ id: group }, { projectId: first.id })));
    const todo = await add(rafi, { projectId: first.id });
    expect(refusalOf(await rafi.send("post", "/todos", { title: "x", projectId: first.id })).message).toBe("A group has room for 1000 to-dos. Please delete some old ones first.");
    expect((await change(rafi, (await add(rafi)).id, { projectId: first.id })).status).toBe(403);
    expect((await rafi.send("delete", `/todos/${todo.id}`)).status).toBe(204);
  });
});

describe("the to-dos of a shared project", () => {
  it("can be added, changed, given and ticked by every member", async () => {
    const { id, tent } = await rafisTrip();
    const nadiasId = await idOf(nadia);
    const added = await add(tisha, { title: "Book the bus", projectId: id, assigneeId: nadiasId });
    expect(added).toMatchObject({ group: { id: group }, assignee: { id: nadiasId, name: "Nadia" }, canDelete: true });
    expect((await change(nadia, tent.id, { title: "Buy two tents", dueDay: "2027-01-12" })).body).toMatchObject({ title: "Buy two tents" });
    expect((await nadia.send("put", `/todos/${tent.id}/done`)).body).toMatchObject({ completedBy: { name: "Nadia" } });
    expect((await page(rafi, id)).project).toMatchObject({ todoCount: 3, doneCount: 1 });
    expect((await rafi.send("delete", `/todos/${tent.id}/done`)).body).toMatchObject({ completedAt: null, completedBy: null });
    const steps = (await change(rafi, tent.id, { steps: [{ title: "Ask Imran" }] })).body as Todo;
    expect((await tisha.send("patch", `/todos/${tent.id}/steps/${steps.steps[0]!.id}`, { isDone: true })).body).toMatchObject({ steps: [{ isDone: true }] });
  });

  it("are on the list, on Home and in the calendar only for who should do them", async () => {
    const { id } = await rafisTrip();
    await add(tisha, { title: "Book the bus", projectId: id, assigneeId: await idOf(nadia), dueDay: "2027-01-10" });
    const shown = async (device: Device) => [
      titles(await todosOf(device)),
      titles(homeSchema.parse((await device.send("get", "/home")).body).todos),
      titles(calendarSchema.parse((await device.send("get", "/calendar?from=2027-01-01&to=2027-01-31")).body).todos),
    ];
    expect(await shown(nadia)).toEqual([["Book the bus"], ["Book the bus"], ["Book the bus"]]);
    for (const device of [tisha, rafi, stranger]) expect(await shown(device)).toEqual([[], [], []]);
    const found = async (device: Device) => titles(searchSchema.parse((await device.send("get", "/search?text=bus")).body).todos);
    expect([await found(tisha), await found(stranger)]).toEqual([["Book the bus"], []]);
    const groupsWith = async (device: Device) => searchSchema.parse((await device.send("get", "/search?text=weekEND")).body).groups.filter(({ isSample }) => !isSample).map(({ name, members }) => [name, members.length]);
    expect([await groupsWith(tisha), await groupsWith(stranger)]).toEqual([[["Weekend Team", 3]], []]);
  });

  it("come with the download of who has shared, added or has to do something, and with the own messages", async () => {
    const { id } = await rafisTrip();
    await add(tisha, { title: "Book the bus", projectId: id, assigneeId: await idOf(nadia) });
    await say(tisha, group, "I have a bus");
    await say(rafi, group, "Thank you");
    const groupOf = async (device: Device) => {
      const { groups } = exportSchema.parse((await device.send("get", "/me/export")).body);
      return groups.filter(({ isSample }) => !isSample).map(({ name, isOwner, messages, projects, todos }) => ({ name, isOwner, messages: messages.map(({ text }) => text), projects: projects.map((one) => one.name), todos: titles(todos) }));
    };
    const name = "Weekend Team";
    expect(await groupOf(tisha)).toEqual([{ name, isOwner: true, messages: ["I have a bus"], projects: [], todos: ["Book the bus"] }]);
    expect(await groupOf(nadia)).toEqual([{ name, isOwner: false, messages: [], projects: [], todos: ["Book the bus"] }]);
    expect(await groupOf(rafi)).toMatchObject([{ name, messages: ["Thank you"], projects: [expect.any(String)] }]);
    expect(await groupOf(stranger)).toEqual([]);
  });

  it("can only be given to somebody of the group", async () => {
    const { id, tent } = await rafisTrip();
    const [strangersId, nadiasId] = [await idOf(stranger), await idOf(nadia)];
    expect(refusalOf(await change(rafi, tent.id, { assigneeId: strangersId })).fields).toEqual({ assigneeId: "This person is not in the group any more." });
    expect((await rafi.send("post", "/todos", { title: "x", projectId: id, assigneeId: strangersId })).status).toBe(400);
    const own = await add(rafi);
    expect(refusalOf(await change(rafi, own.id, { assigneeId: nadiasId })).fields).toEqual({ assigneeId: "Only a to-do of a group can be given to somebody." });
  });

  it("are not there for a stranger, whatever they try", async () => {
    const { id, tent } = await rafisTrip();
    const steps = ((await change(rafi, tent.id, { steps: [{ title: "Ask" }] })).body as Todo).steps;
    const answers = [
      await stranger.send("get", `/todos/${tent.id}`),
      await change(stranger, tent.id, { title: "Mine" }),
      await stranger.send("put", `/todos/${tent.id}/done`),
      await stranger.send("delete", `/todos/${tent.id}/done`),
      await stranger.send("patch", `/todos/${tent.id}/steps/${steps[0]!.id}`, { isDone: true }),
      await stranger.send("delete", `/todos/${tent.id}`),
      await stranger.send("post", "/todos", { id: tent.id, title: "Mine" }),
      await stranger.send("patch", `/projects/${id}`, { name: "Mine" }),
      await stranger.send("delete", `/projects/${id}?todos=delete`),
      await stop(stranger, id),
    ];
    expect(answers.map(({ status }) => status)).toEqual(answers.map(() => 404));
    expect((await stranger.send("post", "/todos", { title: "x", projectId: id })).status).toBe(400);
    expect((await change(stranger, (await add(stranger)).id, { projectId: id })).status).toBe(400);
    expect(await page(rafi, id)).toMatchObject({ project: { name: "Trip", doneCount: 0 }, todos: [{}, {}] });
  });

  it("are deleted only by who has added them, and by the owner of the group", async () => {
    const { id, tent, map } = await rafisTrip();
    expect(refusalOf(await nadia.send("delete", `/todos/${tent.id}`)).message).toBe("Only who has added this to-do and the owner of the group can delete it.");
    expect((await page(nadia, id)).todos.map(({ canDelete }) => canDelete)).toEqual([false, false]);
    expect((await rafi.send("delete", `/todos/${tent.id}`)).status).toBe(204);
    expect((await tisha.send("delete", `/todos/${map.id}`)).status).toBe(204);
  });

  it("take a private to-do in, and never lose one to somebody's own list", async () => {
    const { id, tent } = await rafisTrip();
    const [own, mine] = [await add(nadia, { title: "Bring water" }), await addProject(nadia)];
    expect((await change(nadia, own.id, { projectId: id })).body).toMatchObject({ group: { id: group }, canDelete: true });
    expect(titles((await page(tisha, id)).todos)).toEqual(["Bring water", "Buy a tent", "Find the map"]);
    for (const projectId of [null, mine.id, (await addProject(nadia, { groupId: await makeGroup(nadia) })).id]) {
      expect(refusalOf(await change(nadia, tent.id, { projectId })).fields).toEqual({ projectId: "A to-do of a group can only go to another project of the same group." });
    }
    const second = await addProject(tisha, { groupId: group });
    expect((await change(nadia, tent.id, { projectId: second.id })).body).toMatchObject({ project: { id: second.id } });
  });

  it("repeat in the group, for the same person", async () => {
    const { id } = await rafisTrip();
    const nadiasId = await idOf(nadia);
    const water = await add(rafi, { title: "Water the plants", projectId: id, assigneeId: nadiasId, dueDay: "2027-01-10", repeat: { every: "day", until: null } });
    await nadia.send("put", `/todos/${water.id}/done`);
    const next = (await todosOf(nadia)).find(({ completedAt }) => completedAt === null);
    expect(next).toMatchObject({ dueDay: "2027-01-11", assignee: { id: nadiasId }, completedBy: null, group: { id: group } });
    await rafi.send("delete", `/todos/${water.id}/done`);
    expect((await todosOf(nadia)).map(({ dueDay }) => dueDay)).toEqual(["2027-01-10"]);
  });

  it("go on once when a repeating private one comes in", async () => {
    const { id } = await rafisTrip();
    const first = await add(nadia, { title: "Water the plants", dueDay: "2027-01-10", repeat: { every: "day", until: null } });
    await nadia.send("put", `/todos/${first.id}/done`);
    const [next] = (await todosOf(nadia)).filter(({ completedAt }) => completedAt === null);
    await change(nadia, next!.id, { projectId: id });
    await nadia.send("delete", `/todos/${first.id}/done`);
    expect((await todosOf(nadia)).map(({ id: one, repeat }) => [one, repeat])).toEqual([[first.id, null]]);
  });
});

describe("a to-do that repeats never comes twice", () => {
  const everyDay = { every: "day", until: null };
  const openOf = async (device: Device, id: string) => [
    ...(await todosOf(device)).filter(({ completedAt }) => !completedAt),
    ...(await page(device, id)).todos.filter(({ completedAt }) => !completedAt),
  ].filter(({ repeat }) => repeat !== null);

  it("when its project is shared and the next one is somewhere else", async () => {
    const project = await addProject(rafi);
    const first = await add(rafi, { title: "Water", projectId: project.id, dueDay: "2027-01-10", repeat: everyDay });
    await rafi.send("put", `/todos/${first.id}/done`);
    const next = (await todosOf(rafi)).find(({ completedAt }) => !completedAt)!;
    await change(rafi, next.id, { projectId: null });
    await share(rafi, project.id);
    await rafi.send("delete", `/todos/${first.id}/done`);
    expect((await openOf(rafi, project.id)).map(({ id }) => id)).toEqual([next.id]);
  });

  it.each(["stops being shared", "loses its group"])("when its project %s and the next one is in another project", async (how) => {
    const [project, other] = [await addProject(rafi, { groupId: group }), await addProject(nadia, { groupId: group })];
    const first = await add(rafi, { title: "Water", projectId: project.id, dueDay: "2027-01-10", repeat: everyDay });
    await nadia.send("put", `/todos/${first.id}/done`);
    const next = (await page(rafi, project.id)).todos.find(({ completedAt }) => !completedAt)!;
    await change(rafi, next.id, { projectId: other.id });
    if (how === "loses its group") await tisha.send("delete", `/groups/${group}`);
    else await stop(tisha, project.id);
    await rafi.send("delete", `/todos/${first.id}/done`);
    expect((await page(rafi, project.id)).todos).toMatchObject([{ id: first.id, completedAt: null, repeat: null }]);
    expect((await page(nadia, other.id)).todos).toMatchObject([{ id: next.id, completedAt: null, repeat: { every: "day" } }]);
  });
});

describe("nobody loses a project that they have brought", () => {
  it("so only this person can delete it, with its to-dos", async () => {
    const { id, tent } = await rafisTrip();
    for (const device of [tisha, nadia]) expect(refusalOf(await device.send("delete", `/projects/${id}?todos=delete`)).message).toBe("Only Rafi can delete this project, because Rafi has shared it.");
    expect(refusalOf(await rafi.send("delete", `/projects/${id}`)).message).toBe("A project of a group is deleted together with its to-dos.");
    expect((await rafi.send("delete", `/projects/${id}?todos=delete`)).status).toBe(204);
    expect((await tisha.send("get", `/todos/${tent.id}`)).status).toBe(404);
  });

  it("and the owner of the group can only give it back", async () => {
    const { id, tent } = await rafisTrip();
    await add(nadia, { title: "Bring water", projectId: id, assigneeId: await idOf(tisha) });
    expect(refusalOf(await stop(nadia, id)).message).toBe("Only Rafi and the owner of the group can do this.");
    expect(stoppedSharingSchema.parse((await stop(tisha, id)).body)).toEqual({ project: null });
    expect([await projectsOf(tisha), await projectsOf(nadia), await todosOf(tisha)]).toEqual([[], [], []]);
    const { project, todos } = await page(rafi, id);
    expect(project).toMatchObject({ group: null, sharedBy: null, canDelete: true, canStopSharing: false });
    expect(titles(todos)).toEqual(["Bring water", "Buy a tent", "Find the map"]);
    expect(todos.every(({ assignee, completedBy, canDelete }) => !assignee && !completedBy && canDelete)).toBe(true);
    expect((await nadia.send("get", `/todos/${tent.id}`)).status).toBe(404);
  });

  it("also not when they leave: it stays, and comes back when the sharing ends", async () => {
    const { id } = await rafisTrip();
    const mine = await add(tisha, { title: "For Rafi", projectId: id, assigneeId: await idOf(rafi) });
    await rafi.send("post", `/groups/${group}/leave`, {});
    expect([await projectsOf(rafi), await todosOf(rafi)]).toEqual([[], []]);
    expect((await page(tisha, id)).project.sharedBy?.name).toBe("Rafi");
    expect((await tisha.send("get", `/todos/${mine.id}`)).body).toMatchObject({ assignee: null });
    await stop(tisha, id);
    expect(titles((await page(rafi, id)).todos)).toEqual(["Buy a tent", "Find the map", "For Rafi"]);
  });

  it("also not when the group is deleted, whoever does it", async () => {
    const { id } = await rafisTrip();
    const nadias = await addProject(nadia, { groupId: group, name: "Party" });
    await nadia.send("post", `/groups/${group}/leave`, {});
    await tisha.send("delete", `/groups/${group}`);
    expect([names(await projectsOf(rafi)), names(await projectsOf(nadia)), await projectsOf(tisha)]).toEqual([["Trip"], ["Party"], []]);
    expect((await page(rafi, id)).todos).toHaveLength(2);

    const second = await makeGroup(tisha, rafi);
    await share(rafi, id, second);
    await share(nadia, nadias.id, second);
    await rafi.send("post", `/groups/${second}/leave`, {});
    await tisha.send("post", `/groups/${second}/leave`, {});
    expect((await page(rafi, id)).project.group).toBeNull();
  });

  it("also not when the own list is full", async () => {
    const { id } = await rafisTrip();
    const person = { id: await idOf(rafi) };
    await database.repositories.projects.add(Array.from({ length: 100 }, () => aProject(person)));
    await database.repositories.todos.add(Array.from({ length: 500 }, () => aTodo(person)));
    await stop(tisha, id);
    expect((await page(rafi, id)).todos).toHaveLength(2);
    expect(await projectsOf(rafi)).toHaveLength(101);
    expect((await rafi.send("post", "/projects", { name: "x" })).status).toBe(403);
  });

  it("and when their account is gone, the owner of the group can delete it", async () => {
    const { id } = await rafisTrip();
    await rafi.send("post", "/me/delete", { password: "right password 1" });
    expect((await page(tisha, id)).project).toMatchObject({ sharedBy: null, canDelete: true, canStopSharing: false });
    expect(refusalOf(await stop(tisha, id)).message).toBe("Whoever has shared this project is not here any more, so it stays in the group.");
    expect(refusalOf(await nadia.send("delete", `/projects/${id}?todos=delete`)).message).toBe("Only the owner of the group can delete this project.");
    expect((await tisha.send("delete", `/projects/${id}?todos=delete`)).status).toBe(204);
  });
});

it("somebody who is removed sees nothing of it any more, and has nothing to do there", async () => {
  const { id, tent } = await rafisTrip();
  await change(rafi, tent.id, { assigneeId: await idOf(nadia) });
  await tisha.send("delete", `/groups/${group}/members/${await idOf(nadia)}`);
  expect([await projectsOf(nadia), await todosOf(nadia)]).toEqual([[], []]);
  expect((await change(nadia, tent.id, { title: "Mine" })).status).toBe(404);
  expect((await page(rafi, id)).todos.find((one) => one.id === tent.id)).toMatchObject({ assignee: null, title: "Buy a tent" });
});

it("an id that somebody else has chosen is never taken over", async () => {
  const { id, tent } = await rafisTrip();
  expect((await stranger.send("post", "/projects", { id, name: "Mine" })).status).toBe(404);
  expect((await nadia.send("post", "/todos", { id: tent.id, title: "Sent again", projectId: id })).body).toMatchObject({ title: "Sent again", group: { id: group } });
  expect((await stranger.send("get", `/projects/${newId(Date.now())}`)).status).toBe(404);
});
