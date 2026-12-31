import type { Server } from "node:http";
import type { INestApplication } from "@nestjs/common";
import {
  calendarSchema, categoriesSchema, categorySchema, homeSchema, projectPageSchema, projectSchema, projectsSchema, searchSchema, todoSchema, todosSchema,
  type Project, type Todo,
} from "@life-pulse/shared";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MemoryAuthProvider } from "../../src/adapters/memory/auth-provider.ts";
import { createMemoryDatabase } from "../../src/adapters/memory/database.ts";
import type { Database } from "../../src/ports/database.ts";
import { openPhone, refusalOf, type Device } from "../helpers/devices.ts";
import { signedIn } from "../helpers/signed-in.ts";
import { startApp } from "../helpers/start-app.ts";
import { aTodo } from "../helpers/todos.ts";

/** Sunday, 31 January 2027, 6 pm in Dhaka. */
const now = new Date("2027-01-31T12:00:00Z");
const today = "2027-01-31";
const nobodysId = "00000000-0000-4000-8000-000000000000";

let app: INestApplication<Server>;
let database: Database;
let auth: MemoryAuthProvider;
let tisha: Device;
beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["Date"], now });
  [database, auth] = [createMemoryDatabase(), new MemoryAuthProvider()];
  app = await startApp({ database, auth });
  tisha = await signedIn(app, auth, "tisha");
  await tisha.send("delete", "/me/sample-data");
});
afterEach(async () => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  await app.close();
});

const add = async (device: Device, input: object): Promise<Todo> => {
  const answer = await device.send("post", "/todos", { title: "Buy milk", ...input });
  expect(answer.body).not.toHaveProperty("error");
  return todoSchema.parse(answer.body);
};
const addProject = async (device: Device, input: object = {}): Promise<Project> =>
  projectSchema.parse((await device.send("post", "/projects", { name: "Trip", ...input })).body);
const list = async (device: Device) => todosSchema.parse((await device.send("get", "/todos")).body).todos;
const show = async (device: Device, id: string) => todoSchema.parse((await device.send("get", `/todos/${id}`)).body);
const change = async (device: Device, id: string, input: object) => todoSchema.parse((await device.send("patch", `/todos/${id}`, input)).body);
const finish = async (device: Device, id: string) => todoSchema.parse((await device.send("put", `/todos/${id}/done`)).body);
const reopen = async (device: Device, id: string) => todoSchema.parse((await device.send("delete", `/todos/${id}/done`)).body);
const openDays = async (device: Device) => (await list(device)).filter(({ completedAt }) => !completedAt).map(({ dueDay }) => dueDay);
const categoriesOf = async (device: Device) => categoriesSchema.parse((await device.send("get", "/categories")).body).categories;
const everyMonth = { every: "month", until: null };
const everyDay = { every: "day", until: null };

describe("a to-do", () => {
  it("needs only a title, and has everything else when it is wanted", async () => {
    expect(await add(tisha, {})).toMatchObject({ title: "Buy milk", dueDay: null, priority: "normal", steps: [], repeat: null, isSample: false });

    const [project, [category]] = [await addProject(tisha), await categoriesOf(tisha)];
    const same = {
      title: "Call the landlord", notes: "About the kitchen", dueDay: today, dueTime: "20:00", priority: "high", reminderMinutes: 60,
      steps: [{ title: "Find the receipt" }, { title: "Ask about the tap" }],
    };
    const todo = await add(tisha, { ...same, projectId: project.id, categoryId: category!.id, repeat: everyMonth });
    expect(todo).toMatchObject({ ...same, project: { id: project.id, name: "Trip" }, category, repeat: { every: "month", date: 31, until: null } });
    expect(todo.steps.map(({ isDone }) => isDone)).toEqual([false, false]);
    expect(await show(tisha, todo.id)).toEqual(todo);
  });

  it("explains what is wrong", async () => {
    const wrong = { title: " ", dueDay: "2027-02-30", dueTime: "25:00", priority: "urgent", repeat: { every: "week", weekdays: [], until: null } };
    const { code, fields } = refusalOf(await tisha.send("post", "/todos", wrong));
    expect(code).toBe("invalid_input");
    expect(Object.keys(fields).sort()).toEqual(["dueDay", "dueTime", "priority", "repeat.weekdays", "title"]);
    const over = { title: "x", dueDay: today, repeat: { every: "day", until: "2027-01-30" } };
    expect(refusalOf(await tisha.send("post", "/todos", over)).fields).toEqual({ "repeat.until": "Please choose a day after the date of the to-do." });
  });

  it("loses what makes no sense without its date or its time", async () => {
    const todo = await add(tisha, { dueDay: today, dueTime: "20:00", reminderMinutes: 10, repeat: everyDay });
    expect(await change(tisha, todo.id, { dueTime: null })).toMatchObject({ dueTime: null, reminderMinutes: 0, repeat: everyDay });
    expect(await change(tisha, todo.id, { dueDay: null })).toMatchObject({ dueDay: null, reminderMinutes: null, repeat: null });
  });

  it("is changed in parts, and changes of two devices at the same moment both stay", async () => {
    const todo = await add(tisha, { steps: [{ title: "one" }, { title: "two" }] });
    const phone = await signedIn(app, auth, "tisha", openPhone(app));
    await Promise.all([
      change(tisha, todo.id, { title: "New title" }),
      change(phone, todo.id, { priority: "low" }),
      ...todo.steps.map(({ id }) => phone.send("patch", `/todos/${todo.id}/steps/${id}`, { isDone: true })),
    ]);
    const changed = await show(tisha, todo.id);
    expect(changed).toMatchObject({ title: "New title", priority: "low" });
    expect(changed.steps.map(({ isDone }) => isDone)).toEqual([true, true]);
  });

  it("keeps the ticks of its steps when they are moved, renamed and removed", async () => {
    const todo = await add(tisha, { steps: [{ title: "one" }, { title: "two" }, { title: "three" }] });
    const [one, two, three] = todo.steps;
    await tisha.send("patch", `/todos/${todo.id}/steps/${three!.id}`, { isDone: true });
    const steps = [{ id: three!.id, title: "THREE" }, { title: "new" }, { id: one!.id, title: "one" }, { id: one!.id, title: "twice" }];
    const changed = await change(tisha, todo.id, { steps });
    expect(changed.steps.map(({ title, isDone }) => [title, isDone])).toEqual([["THREE", true], ["new", false], ["one", false], ["twice", false]]);
    expect(new Set(changed.steps.map(({ id }) => id)).size).toBe(4);
    expect(refusalOf(await tisha.send("patch", `/todos/${todo.id}/steps/${two!.id}`, { isDone: true })).code).toBe("not_found");
  });

  it("is deleted", async () => {
    const todo = await add(tisha, {});
    expect((await tisha.send("delete", `/todos/${todo.id}`)).status).toBe(204);
    expect(refusalOf(await tisha.send("get", `/todos/${todo.id}`))).toMatchObject({ code: "not_found", message: "This to-do is not here any more." });
    expect(refusalOf(await tisha.send("delete", `/todos/${todo.id}`)).code).toBe("not_found");
    expect(refusalOf(await tisha.send("get", "/todos/abc")).code).toBe("not_found");
  });

  it("is in the list while it is open and on the day it was finished, in the time zone of the person", async () => {
    const todo = await add(tisha, {});
    await finish(tisha, todo.id);
    expect(await list(tisha)).toHaveLength(1);
    // 11:59 pm and midnight in Dhaka.
    vi.setSystemTime(new Date("2027-01-31T17:59:00Z"));
    expect(await list(tisha)).toHaveLength(1);
    vi.setSystemTime(new Date("2027-01-31T18:00:00Z"));
    expect(await list(tisha)).toEqual([]);
    // In New York, it is still the same day.
    await tisha.send("patch", "/me", { timeZone: "America/New_York" });
    expect(await list(tisha)).toHaveLength(1);
  });
});

describe("a to-do that repeats", () => {
  it("comes again when it is finished, with the last day of a short month and then the chosen day", async () => {
    const steps = [{ title: "Find the receipt" }];
    await add(tisha, { title: "Rent", notes: "In cash", dueDay: today, dueTime: "20:00", priority: "high", reminderMinutes: 60, repeat: everyMonth, steps });
    const days: (string | null)[] = [];
    for (let count = 0; count < 4; count++) {
      const next = (await list(tisha)).find(({ completedAt }) => !completedAt)!;
      days.push(next.dueDay);
      expect(next).toMatchObject({ title: "Rent", notes: "In cash", dueTime: "20:00", priority: "high", reminderMinutes: 60 });
      expect(next.steps).toMatchObject([{ title: "Find the receipt", isDone: false }]);
      await tisha.send("patch", `/todos/${next.id}/steps/${next.steps[0]!.id}`, { isDone: true });
      await finish(tisha, next.id);
    }
    expect(days).toEqual(["2027-01-31", "2027-02-28", "2027-03-31", "2027-04-30"]);
  });

  it("still knows its chosen day when something else is changed in a short month", async () => {
    const first = await add(tisha, { dueDay: today, repeat: everyMonth });
    await finish(tisha, first.id);
    const february = (await list(tisha)).find(({ completedAt }) => !completedAt)!;
    // The form of the apps sends everything, also what is the same as before.
    const changed = await change(tisha, february.id, { title: "New", dueDay: "2027-02-28", repeat: everyMonth });
    expect(changed.repeat).toEqual({ every: "month", date: 31, until: null });
    // Another date is a new choice.
    expect((await change(tisha, february.id, { dueDay: "2027-02-15" })).repeat).toEqual({ every: "month", date: 15, until: null });
  });

  it("skips the dates that were missed", async () => {
    const todo = await add(tisha, { dueDay: "2027-01-10", repeat: { every: "week", weekdays: [7], until: null } });
    await finish(tisha, todo.id);
    expect(await openDays(tisha)).toEqual(["2027-02-07"]);
  });

  it("uses the day of the person: after midnight in Dhaka, it is tomorrow", async () => {
    const todo = await add(tisha, { dueDay: "2027-01-30", repeat: everyDay });
    vi.setSystemTime(new Date("2027-01-31T18:30:00Z"));
    await finish(tisha, todo.id);
    expect(await openDays(tisha)).toEqual(["2027-02-02"]);
  });

  it("does not come again after its last day", async () => {
    const todo = await add(tisha, { dueDay: today, repeat: { every: "day", until: today } });
    await finish(tisha, todo.id);
    expect(await openDays(tisha)).toEqual([]);
  });

  it("comes only once, also when it is ticked off many times at the same moment", async () => {
    const todo = await add(tisha, { dueDay: today, repeat: everyDay });
    await Promise.all(Array.from({ length: 5 }, () => finish(tisha, todo.id)));
    expect(await openDays(tisha)).toEqual(["2027-02-01"]);
  });

  it("goes back when the tick was a mistake", async () => {
    const todo = await add(tisha, { dueDay: today, repeat: everyDay });
    await finish(tisha, todo.id);
    expect(await reopen(tisha, todo.id)).toMatchObject({ completedAt: null, repeat: everyDay });
    expect(await openDays(tisha)).toEqual([today]);
    // And again, as often as somebody likes.
    await finish(tisha, todo.id);
    expect(await openDays(tisha)).toEqual(["2027-02-01"]);
  });

  it("keeps the next one when it is in use already, and only that one goes on", async () => {
    const todo = await add(tisha, { dueDay: today, repeat: everyDay });
    await finish(tisha, todo.id);
    const next = (await list(tisha)).find(({ id }) => id !== todo.id)!;
    await change(tisha, next.id, { title: "In use" });
    expect(await reopen(tisha, todo.id)).toMatchObject({ completedAt: null, repeat: null });
    expect(await openDays(tisha)).toHaveLength(2);
    // It can get a new rule, and then it comes again on its own.
    await change(tisha, todo.id, { repeat: everyDay });
    await finish(tisha, todo.id);
    expect(await openDays(tisha)).toEqual(["2027-02-01", "2027-02-01"]);
  });

  it("does not come again when the open one is deleted", async () => {
    const todo = await add(tisha, { dueDay: today, repeat: everyDay });
    await tisha.send("delete", `/todos/${todo.id}`);
    expect(await list(tisha)).toEqual([]);
  });
});

describe("projects", () => {
  it("count what is done, and show their to-dos", async () => {
    const trip = await addProject(tisha, { deadline: "2027-02-02" });
    const [ticket] = [await add(tisha, { title: "Buy the ticket", projectId: trip.id }), await add(tisha, { title: "Pack", projectId: trip.id })];
    await finish(tisha, ticket.id);
    const page = projectPageSchema.parse((await tisha.send("get", `/projects/${trip.id}`)).body);
    expect(page.project).toEqual({ ...trip, todoCount: 2, doneCount: 1 });
    expect(page.todos.map(({ title }) => title).sort()).toEqual(["Buy the ticket", "Pack"]);
    expect(projectsSchema.parse((await tisha.send("get", "/projects")).body).projects).toEqual([page.project]);
  });

  it("are renamed, finished and opened again", async () => {
    const { id } = await addProject(tisha);
    const edit = async (input: object) => projectSchema.parse((await tisha.send("patch", `/projects/${id}`, input)).body);
    expect(await edit({ name: "Long trip", deadline: "2027-03-01" })).toMatchObject({ name: "Long trip", deadline: "2027-03-01", finishedAt: null });
    expect(await edit({ isFinished: true })).toMatchObject({ name: "Long trip", finishedAt: now.toISOString() });
    expect(await edit({ isFinished: false, deadline: null })).toMatchObject({ finishedAt: null, deadline: null });
  });

  it("leave their to-dos when they are deleted, and take them only when that was chosen", async () => {
    const [trip, move] = [await addProject(tisha), await addProject(tisha, { name: "Move" })];
    const [pack] = [await add(tisha, { title: "Pack", projectId: trip.id }), await add(tisha, { title: "Paint", projectId: move.id })];
    expect((await tisha.send("delete", `/projects/${trip.id}`)).status).toBe(204);
    expect(await show(tisha, pack.id)).toMatchObject({ title: "Pack", project: null });
    await tisha.send("delete", `/projects/${move.id}?todos=delete`);
    expect((await list(tisha)).map(({ title }) => title)).toEqual(["Pack"]);
    expect(refusalOf(await tisha.send("delete", `/projects/${trip.id}`)).code).toBe("not_found");
  });
});

describe("categories", () => {
  it("start with four, and can be added, renamed and deleted", async () => {
    const names = async () => (await categoriesOf(tisha)).map(({ name }) => name);
    expect(await names()).toEqual(["Health", "Home", "Study", "Work"]);
    const garden = categorySchema.parse((await tisha.send("post", "/categories", { name: " Garden " })).body);
    const todo = await add(tisha, { categoryId: garden.id });
    await tisha.send("patch", `/categories/${garden.id}`, { name: "Plants" });
    expect((await show(tisha, todo.id)).category).toEqual({ id: garden.id, name: "Plants" });
    expect((await tisha.send("delete", `/categories/${garden.id}`)).status).toBe(204);
    expect((await show(tisha, todo.id)).category).toBeNull();
    expect(await names()).toEqual(["Health", "Home", "Study", "Work"]);
  });

  it("have each name once", async () => {
    const taken = { name: "You have a category with this name already." };
    expect(refusalOf(await tisha.send("post", "/categories", { name: "home" })).fields).toEqual(taken);
    const [health] = await categoriesOf(tisha);
    expect(refusalOf(await tisha.send("patch", `/categories/${health!.id}`, { name: "HOME" })).fields).toEqual(taken);
    expect((await tisha.send("patch", `/categories/${health!.id}`, { name: "HEALTH" })).status).toBe(200);
  });
});

describe("Home", () => {
  it("has what counts today: in the time zone of the person, and only running habits", async () => {
    const home = async () => homeSchema.parse((await tisha.send("get", "/home")).body);
    expect(await home()).toEqual({
      todos: [], habits: [], project: null, money: { month: "2027-01", currency: "BDT", spent: 0, income: 0, budget: null, byCategory: [] },
    });
    const late = await add(tisha, { title: "Late", dueDay: "2027-01-30" });
    await add(tisha, { title: "Today", dueDay: today });
    await add(tisha, { title: "Tomorrow", dueDay: "2027-02-01" });
    await finish(tisha, (await add(tisha, { title: "Done without a date" })).id);
    await add(tisha, { title: "Without a date" });
    await addProject(tisha, { name: "No deadline" });
    const done = await addProject(tisha, { name: "Finished", deadline: "2027-02-01" });
    await tisha.send("patch", `/projects/${done.id}`, { isFinished: true });
    await addProject(tisha, { name: "Later", deadline: "2027-03-01" });
    await addProject(tisha, { name: "Next", deadline: "2027-02-20" });
    await tisha.send("post", "/habits", { name: "Read" });
    const stopped = (await tisha.send("post", "/habits", { name: "Stopped" })).body as { id: string };
    await tisha.send("patch", `/habits/${stopped.id}`, { isStopped: true });
    await tisha.send("post", "/money/entries", { kind: "spending", amount: 500, currency: "BDT", day: today });
    await tisha.send("post", "/money/entries", { kind: "spending", amount: 9, currency: "USD", day: today });

    const { todos, habits, project, money } = await home();
    expect(todos.map(({ title }) => title).sort()).toEqual(["Done without a date", "Late", "Today"]);
    expect([habits.map(({ name }) => name), project?.name, money.spent]).toEqual([["Read"], "Next", 500]);

    // Two hours later it is February in Dhaka: another day, another month.
    vi.setSystemTime(new Date("2027-01-31T18:00:00Z"));
    const february = await home();
    expect(february.todos.map(({ title }) => title).sort()).toEqual(["Late", "Today", "Tomorrow"]);
    expect(february.money).toMatchObject({ month: "2027-02", spent: 0 });
    expect(late.dueDay).toBe("2027-01-30");
  });
});

describe("the calendar and the search", () => {
  it("have habits and money too", async () => {
    const { id } = (await tisha.send("post", "/habits", { name: "New shoes every day", reminderTime: "20:00" })).body as { id: string };
    await tisha.send("put", `/habits/${id}/days/2027-01-30`, { isDone: true });
    const shoes = { kind: "spending", amount: 500, note: "Shoes" };
    await tisha.send("post", "/money/entries", { ...shoes, currency: "BDT", day: "2027-01-31" });
    await tisha.send("post", "/money/entries", { ...shoes, currency: "USD", day: "2027-01-01" });
    await tisha.send("post", "/money/entries", { ...shoes, currency: "USD", day: "2026-12-31" });
    const calendar = calendarSchema.parse((await tisha.send("get", "/calendar?from=2027-01-01&to=2027-01-31")).body);
    const days = [{ day: "2027-01-30", count: 1, goal: 1 }];
    expect(calendar.habitDays).toEqual([{ id, name: "New shoes every day", reminderTime: "20:00", isStopped: false, days }]);
    expect(calendar.entries.map(({ day, currency }) => [day, currency]).sort()).toEqual([["2027-01-01", "USD"], ["2027-01-31", "BDT"]]);
    const found = searchSchema.parse((await tisha.send("get", "/search?text=shoes")).body);
    expect([found.habits.map((habit) => habit.id), found.entries.map(({ day }) => day)]).toEqual([[id], ["2027-01-31", "2027-01-01", "2026-12-31"]]);
  });

  it("have to-dos and projects", async () => {
    await add(tisha, { title: "Football", dueDay: "2027-02-03", steps: [{ title: "Find the shoes" }] });
    await add(tisha, { title: "Walk", notes: "With the new SHOES", dueDay: "2026-12-01", repeat: everyDay });
    await add(tisha, { title: "No date" });
    await addProject(tisha, { name: "New shoes", deadline: "2027-02-28" });
    const calendar = calendarSchema.parse((await tisha.send("get", "/calendar?from=2027-02-01&to=2027-02-28")).body);
    expect([calendar.todos.map(({ title }) => title).sort(), calendar.projects.map(({ name }) => name)]).toEqual([["Football", "Walk"], ["New shoes"]]);
    const found = searchSchema.parse((await tisha.send("get", "/search?text=%20shoes")).body);
    expect([found.todos.map(({ title }) => title).sort(), found.projects.map(({ name }) => name)]).toEqual([["Football", "Walk"], ["New shoes"]]);
  });

  it("refuse questions that make no sense", async () => {
    const ask = async (path: string) => refusalOf(await tisha.send("get", path)).code;
    expect([
      await ask("/calendar"), await ask("/calendar?from=2027-02-01&to=2027-01-01"), await ask("/calendar?from=2027-01-01&to=2029-01-01"),
      await ask("/calendar?from=today&to=2027-01-01"), await ask("/search"), await ask("/search?text=%20"), await ask("/search?text=a&text=b"),
    ]).toEqual(Array(7).fill("invalid_input"));
  });
});

describe("other people", () => {
  it("cannot see, change, delete or use anything of somebody else, and learn nothing from the answer", async () => {
    const project = await addProject(tisha);
    const category = categorySchema.parse((await tisha.send("post", "/categories", { name: "Secret" })).body);
    const todo = await add(tisha, {
      title: "Secret", dueDay: today, projectId: project.id, categoryId: category.id, repeat: everyDay, steps: [{ title: "Secret step" }],
    });
    await tisha.send("post", "/habits", { name: "Secret habit" });
    await tisha.send("post", "/money/entries", { kind: "spending", amount: 1, currency: "BDT", day: today, note: "Secret gift" });
    const rafi = await signedIn(app, auth, "rafi");
    await rafi.send("delete", "/me/sample-data");
    const nadia = openPhone(app);
    await nadia.send("post", "/demo", {});
    await nadia.send("delete", "/me/sample-data");
    const before = [await show(tisha, todo.id), (await tisha.send("get", `/projects/${project.id}`)).body, await categoriesOf(tisha)];

    for (const stranger of [rafi, nadia]) {
      const tries = (todoId: string, stepId: string, projectId: string, categoryId: string) =>
        [
          ["get", `/todos/${todoId}`], ["patch", `/todos/${todoId}`, { title: "Mine" }], ["put", `/todos/${todoId}/done`], ["delete", `/todos/${todoId}/done`],
          ["patch", `/todos/${todoId}/steps/${stepId}`, { isDone: true }], ["delete", `/todos/${todoId}`],
          ["get", `/projects/${projectId}`], ["patch", `/projects/${projectId}`, { name: "Mine" }], ["delete", `/projects/${projectId}`],
          ["delete", `/projects/${projectId}?todos=delete`],
          ["patch", `/categories/${categoryId}`, { name: "Mine" }], ["delete", `/categories/${categoryId}`],
          ["post", "/todos", { title: "Mine", projectId }], ["post", "/todos", { title: "Mine", categoryId }],
        ] as const;
      const ids = [todo.id, todo.steps[0]!.id, project.id, category.id] as const;
      const [real, invented] = [tries(...ids), tries(nobodysId, nobodysId, nobodysId, nobodysId)];
      for (const [index, [method, path, body]] of real.entries()) {
        const answer = await stranger.send(method, path, body);
        expect([path, answer.status]).toEqual([path, path === "/todos" ? 400 : 404]);
        const [, inventedPath, inventedBody] = invented[index]!;
        expect(refusalOf(answer)).toEqual(refusalOf(await stranger.send(method, inventedPath, inventedBody)));
      }
      // Also not with an own to-do that takes over a step, a project or a category.
      const own = await add(stranger, {});
      const { steps } = await change(stranger, own.id, { steps: [{ id: todo.steps[0]!.id, title: "Mine" }] });
      expect(steps[0]!.id).not.toBe(todo.steps[0]!.id);
      expect(refusalOf(await stranger.send("patch", `/todos/${own.id}`, { projectId: project.id })).fields).toHaveProperty("projectId");
      expect(refusalOf(await stranger.send("patch", `/todos/${own.id}`, { categoryId: category.id })).fields).toHaveProperty("categoryId");

      const seen = await Promise.all(
        ["/todos", "/projects", "/categories", "/home", "/habits", "/money/months/2027-01", "/search?text=secret", "/calendar?from=2027-01-01&to=2027-02-28", "/me/export"].map((path) => stranger.send("get", path)),
      );
      expect(JSON.stringify(seen.map(({ body }) => body as unknown))).not.toMatch(/secret/i);
    }
    expect([await show(tisha, todo.id), (await tisha.send("get", `/projects/${project.id}`)).body, await categoriesOf(tisha)]).toEqual(before);
  });

  it("cannot do anything without a login", async () => {
    const nobody = openPhone(app);
    for (const path of ["/todos", "/projects", "/categories", "/home", "/habits", "/money/months/2027-01", "/search?text=a", "/calendar?from=2027-01-01&to=2027-01-02", "/me/sample-data"]) {
      expect(refusalOf(await nobody.send("get", path)).code).toBe("not_signed_in");
    }
  });
});

describe("the room for one person", () => {
  it("is big, and has an end", async () => {
    const user = (await database.repositories.users.findBySubject((await auth.findLogin("tisha@example.com"))!.subject))!;
    await database.repositories.todos.add(Array.from({ length: 500 }, () => aTodo(user)));
    expect(refusalOf(await tisha.send("post", "/todos", { title: "One more" })).message).toMatch(/^There is room for 500 open to-dos/);
  });

  it("is smaller in a demo visit", async () => {
    const nadia = openPhone(app);
    await nadia.send("post", "/demo", {});
    for (let count = 0; count < 60; count++) await add(nadia, {});
    expect(refusalOf(await nadia.send("post", "/todos", { title: "One more" })).message).toMatch(/^A demo visit has room for 60 new things/);
  });
});

describe("a character that Postgres cannot save", () => {
  it("is refused in every text of the plans, and in the search", async () => {
    const { id } = await add(tisha, {});
    const bad = "a\0b";
    for (const [method, path, body] of [
      ["post", "/todos", { title: bad }],
      ["patch", `/todos/${id}`, { notes: bad }],
      ["patch", `/todos/${id}`, { steps: [{ title: bad }] }],
      ["post", "/projects", { name: bad }],
      ["post", "/categories", { name: bad }],
      ["patch", "/me", { name: bad }],
      ["get", "/search?text=a%00b", undefined],
    ] as const) {
      expect((await tisha.send(method, path, body)).status, path).toBe(400);
    }
  });
});
