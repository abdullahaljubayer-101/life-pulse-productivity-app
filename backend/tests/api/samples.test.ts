import type { Server } from "node:http";
import type { INestApplication } from "@nestjs/common";
import {
  calendarItems, calendarSchema, dayIn, exportSchema, projectSchema, projectsSchema, samplesSchema, todoListsOf, todoSchema, todosSchema,
} from "@life-pulse/shared";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MemoryAuthProvider } from "../../src/adapters/memory/auth-provider.ts";
import { createMemoryDatabase } from "../../src/adapters/memory/database.ts";
import type { Database } from "../../src/ports/database.ts";
import { sampleData } from "../../src/samples/sample-data.ts";
import { openBrowser, openPhone, refusalOf, type Device } from "../helpers/devices.ts";
import { aPerson } from "../helpers/people.ts";
import { signedIn } from "../helpers/signed-in.ts";
import { startApp } from "../helpers/start-app.ts";

/** Thursday, 31 December 2026, 6 pm in Dhaka. */
const now = new Date("2026-12-31T12:00:00Z");

let app: INestApplication<Server>;
let database: Database;
let auth: MemoryAuthProvider;
beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["Date"], now });
  [database, auth] = [createMemoryDatabase(), new MemoryAuthProvider()];
  app = await startApp({ database, auth });
});
afterEach(async () => {
  vi.useRealTimers();
  await app.close();
});

const listOf = async (device: Device) => todosSchema.parse((await device.send("get", "/todos")).body).todos;
const projectsOf = async (device: Device) => projectsSchema.parse((await device.send("get", "/projects")).body).projects;
const samplesOf = async (device: Device, method: "get" | "post" | "delete" = "get") =>
  samplesSchema.parse((await device.send(method, "/me/sample-data")).body);
const visitor = async (timeZone = "Asia/Dhaka") => {
  const device = openBrowser(app);
  await device.send("post", "/demo", { timeZone });
  return device;
};
const all = { todos: 25, projects: 2, changed: 0 };

describe("the sample data", () => {
  it.each([
    ["a new account", () => signedIn(app, auth, "tisha", openPhone(app))],
    ["a demo visit", () => visitor()],
  ])("fills every page for %s", async (_name, arrive) => {
    const device = await arrive();
    const lists = todoListsOf(await listOf(device), { timeZone: "Asia/Dhaka", now });
    expect(lists.map(({ name, todos }) => [name, todos.length])).toEqual([
      ["Still to do", 2], ["Done today", 3], ["Tomorrow", 3], ["Later", 7], ["Without a date", 1],
    ]);
    expect(lists[0]?.todos.map(({ title }) => title)).toEqual(["Football with the team", "Call the landlord"]);
    expect(await projectsOf(device)).toMatchObject([
      { name: "Cox's Bazar trip", deadline: "2027-01-02", doneCount: 6, todoCount: 10 }, { name: "Learn the guitar", doneCount: 1, todoCount: 3 },
    ]);
    const days = { from: "2026-12-01", to: "2027-01-31" };
    const calendar = calendarSchema.parse((await device.send("get", `/calendar?from=${days.from}&to=${days.to}`)).body);
    expect(calendarItems(calendar, { ...days, today: "2026-12-31" }).size).toBeGreaterThan(15);
    expect(await samplesOf(device)).toEqual(all);
  });

  it("is about the day of the visitor", async () => {
    const kiritimati = await listOf(await visitor("Pacific/Kiritimati"));
    expect(kiritimati.find(({ title }) => title === "Football with the team")).toMatchObject({
      dueDay: dayIn("Pacific/Kiritimati", now), repeat: { every: "week", weekdays: [5], until: null },
    });
  });

  it("never reminds anybody of something that is invented, and fits on every day of the year", () => {
    const owner = aPerson();
    for (let day = 0; day < 366; day++) {
      const { todos, projects } = sampleData(owner, [], new Date(now.getTime() + day * 24 * 60 * 60_000));
      expect([todos.length, projects.length]).toEqual([all.todos, all.projects]);
      expect(todos.every(({ reminderMinutes, isSample, changedAt }) => reminderMinutes === null && isSample && changedAt === null)).toBe(true);
    }
  });

  it("goes with one request, also what was changed, and everything else stays", async () => {
    const tisha = await signedIn(app, auth, "tisha");
    const rafi = await signedIn(app, auth, "rafi");
    const [football, landlord] = await listOf(tisha);
    const [trip] = await projectsOf(tisha);
    const own = todoSchema.parse((await tisha.send("post", "/todos", { title: "My own", projectId: trip!.id })).body);
    const ownProject = projectSchema.parse((await tisha.send("post", "/projects", { name: "My project" })).body);
    // Changed, ticked off with a next one, a step, and a sample that is in an own project now.
    await tisha.send("patch", `/projects/${trip!.id}`, { name: "Our trip" });
    await tisha.send("put", `/todos/${football!.id}/done`);
    await tisha.send("patch", `/todos/${landlord!.id}/steps/${landlord!.steps[1]!.id}`, { isDone: true });
    await tisha.send("patch", `/todos/${landlord!.id}`, { projectId: ownProject.id });
    expect(await samplesOf(tisha)).toEqual({ todos: 26, projects: 2, changed: 3 });

    expect(await samplesOf(tisha, "delete")).toEqual({ todos: 0, projects: 0, changed: 0 });
    expect(await listOf(tisha)).toEqual([{ ...own, project: null }]);
    expect(await projectsOf(tisha)).toEqual([ownProject]);
    expect(await samplesOf(rafi)).toEqual(all);
  });

  it("can be added to an account without it, and never twice", async () => {
    const tisha = await signedIn(app, auth, "tisha");
    expect(refusalOf(await tisha.send("post", "/me/sample-data")).message).toBe("The sample data is here already.");
    await samplesOf(tisha, "delete");
    const answers = await Promise.all(Array.from({ length: 3 }, () => tisha.send("post", "/me/sample-data")));
    expect(answers.map(({ status }) => status).sort()).toEqual([200, 403, 403]);
    expect(await samplesOf(tisha)).toEqual(all);
  });

  it("does not come to an account that was here before, until somebody asks for it", async () => {
    auth.addLogin("old@example.com", "right password 1", true);
    const { subject } = (await auth.findLogin("old@example.com"))!;
    await database.repositories.users.create(aPerson({ authSubject: subject, email: "old@example.com" }));
    const old = await signedIn(app, auth, "old");
    expect(await listOf(old)).toEqual([]);
    expect(await samplesOf(old, "post")).toEqual(all);
  });
});

it("the export has every to-do, project and category", async () => {
  const tisha = await signedIn(app, auth, "tisha");
  const { todos, projects, categories } = exportSchema.parse((await tisha.send("get", "/me/export")).body);
  expect([todos.length, projects.length, categories.sort()]).toEqual([25, 2, ["Health", "Home", "Study", "Work"]]);
  expect(todos.find(({ title }) => title === "Return the library books")?.completedAt).toBe("2026-12-23T06:00:00.000Z");
});
