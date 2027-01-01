import type { Server } from "node:http";
import type { INestApplication } from "@nestjs/common";
import {
  bestHabit, calendarItems, calendarSchema, dayIn, exportSchema, habitSchema, habitsSchema, homeSchema, longestStreakOf, moneyLeft, moneyMonthSchema,
  projectSchema, projectsSchema, samplesSchema, streakOf, todayTodos, todoListsOf, todoSchema, todosSchema,
} from "@life-pulse/shared";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MemoryAuthProvider } from "../../src/adapters/memory/auth-provider.ts";
import { createMemoryDatabase } from "../../src/adapters/memory/database.ts";
import type { Database } from "../../src/ports/database.ts";
import { sampleData } from "../../src/samples/sample-data.ts";
import { sampleHabits } from "../../src/samples/sample-habits.ts";
import { sampleMoney } from "../../src/samples/sample-money.ts";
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
const habitsOf = async (device: Device) => habitsSchema.parse((await device.send("get", "/habits")).body).habits;
const moneyOf = async (device: Device, month = "2026-12") => moneyMonthSchema.parse((await device.send("get", `/money/months/${month}`)).body);
const all = { todos: 25, projects: 2, habits: 3, entries: 46, groups: 2, changed: 0 };
const none = { todos: 0, projects: 0, habits: 0, entries: 0, groups: 0, changed: 0 };

describe("the sample data", () => {
  it.each([
    ["a new account", () => signedIn(app, auth, "tisha", openPhone(app))],
    ["a demo visit", () => visitor()],
  ])("fills every page for %s", async (_name, arrive) => {
    const device = await arrive();
    const lists = todoListsOf(await listOf(device), { timeZone: "Asia/Dhaka", now });
    expect(lists.map(({ name, todos }) => [name, todos.length])).toEqual([
      ["Still to do", 2], ["Done today", 3], ["Tomorrow", 3], ["Later", 8], ["Without a date", 1],
    ]);
    expect(lists[0]?.todos.map(({ title }) => title)).toEqual(["Football with the team", "Call the landlord"]);
    expect(await projectsOf(device)).toMatchObject([
      { name: "Cox's Bazar trip", deadline: "2027-01-02", doneCount: 6, todoCount: 10 }, { name: "Learn the guitar", doneCount: 1, todoCount: 3 },
      { name: "Hotel and bus", group: { name: "Cox's Bazar trip" }, doneCount: 1, todoCount: 5 }, { name: "Football on the weekend", group: { name: "Weekend Team" }, doneCount: 1, todoCount: 3 },
    ]);
    const days = { from: "2026-12-01", to: "2027-01-31" };
    const calendar = calendarSchema.parse((await device.send("get", `/calendar?from=${days.from}&to=${days.to}`)).body);
    expect(calendarItems(calendar, { ...days, today: "2026-12-31" }).size).toBeGreaterThan(15);
    expect(await samplesOf(device)).toEqual(all);

    const habits = await habitsOf(device);
    expect(habits.map((habit) => [habit.name, streakOf(habit, "2026-12-31"), longestStreakOf(habit, "2026-12-31"), habit.days.at(-1)?.count])).toEqual([
      ["Read 20 minutes", 12, 21, 0], ["Walk 30 minutes", 5, 5, 1], ["Drink 8 glasses", 3, 3, 6],
    ]);
    const december = await moneyOf(device);
    expect(moneyLeft(december)).toEqual({ label: "Left to spend", text: "৳5,650", isOver: false });
    expect(december.byCategory.map(({ category, spent }) => [category?.name, spent / 100])).toEqual([
      ["Food", 5200], ["Rent", 4500], ["Transport", 1850], ["Fun", 1600], ["Phone and internet", 1200],
    ]);
    expect(december).toMatchObject({ spent: 1_435_000, budget: 2_000_000, income: 5_200_000, hasSamples: true, otherCurrencies: [] });
    expect(december.months.every(({ spent, income }) => spent > 1_000_000 && income > 0)).toBe(true);
    // It is 6 pm.
    expect(december.entries.filter(({ day }) => day === "2026-12-31").map(({ note, time }) => [note, time]).slice(0, 3)).toEqual([
      ["Groceries", "16:00"], ["Lunch", "13:15"], ["Bus fare", "09:10"],
    ]);

    const home = homeSchema.parse((await device.send("get", "/home")).body);
    expect(todayTodos(home.todos, { timeZone: "Asia/Dhaka", now }).text).toBe("3/5");
    expect([bestHabit(home.habits, "2026-12-31")?.name, home.project?.name]).toEqual(["Read 20 minutes", "Cox's Bazar trip"]);
    expect(home.money).toEqual({ month: "2026-12", currency: "BDT", spent: 1_435_000, income: 5_200_000, budget: 2_000_000, byCategory: december.byCategory });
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
      expect(sampleHabits(owner, new Date(now.getTime() + day * 24 * 60 * 60_000)).every(({ reminderTime }) => reminderTime === null)).toBe(true);
    }
  });

  it("has money on each day that has come, never in the future, and in the currency of the person", () => {
    for (const currency of ["BDT", "USD"] as const) {
      const owner = aPerson({ currency });
      let before = { today: "", spent: 0 };
      for (let day = 0; day < 366; day++) {
        const moment = new Date(Date.UTC(2027, 1, 27, 20) + day * 24 * 60 * 60_000);
        const today = dayIn(owner.timeZone, moment);
        const { entries, budget } = sampleMoney(owner, [], moment);
        const ofMonth = entries.filter((entry) => entry.day.startsWith(today.slice(0, 7)));
        const spent = ofMonth.filter(({ kind }) => kind === "spending").reduce((sum, { amount }) => sum + amount, 0);
        // It only grows during a month, from what was bought on its first day to the whole sum, and the budget is enough for it.
        const [first, whole, most] = currency === "BDT" ? [42_000, 1_435_000, 2_000_000] : [2_100, 71_750, 100_000];
        if (today.endsWith("-01")) expect([today, spent]).toEqual([today, first]);
        else if (before.today) expect(spent).toBeGreaterThanOrEqual(before.spent);
        if (Number(today.slice(8)) >= 26) expect([today, spent]).toEqual([today, whole]);
        expect(budget.amount).toBe(most);
        // No day looks as if somebody does nothing else than paying: three of today, and at most one that belongs to the day.
        const counts = Map.groupBy(ofMonth, (entry) => entry.day);
        for (const [one, all] of counts) expect(all.length).toBeLessThanOrEqual(one === today ? 4 : 1);
        expect(entries.every((entry) => entry.day <= today && entry.currency === currency && Number.isInteger(entry.amount))).toBe(true);
        // It is 2 am in Dhaka, so nothing has a time yet.
        expect(entries.every(({ time }) => time === null)).toBe(true);
        before = { today, spent };
      }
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
    expect(await samplesOf(tisha)).toEqual({ ...all, todos: 26, changed: 3 });
    // Ticking a habit off and another amount count as changes too. The budget is the own one of Tisha now.
    const [read] = await habitsOf(tisha);
    const { entries } = await moneyOf(tisha);
    await tisha.send("put", `/habits/${read!.id}/days/2026-12-31`, { isDone: true });
    await tisha.send("patch", `/money/entries/${entries[0]!.id}`, { amount: 5 });
    await tisha.send("put", "/money/budgets/2026-12", { amount: 700, currency: "BDT" });
    await tisha.send("post", "/money/entries", { kind: "spending", amount: 300, currency: "BDT", day: "2026-12-31" });
    const ownHabit = habitSchema.parse((await tisha.send("post", "/habits", { name: "My habit" })).body);
    expect(await samplesOf(tisha)).toEqual({ ...all, todos: 26, changed: 5 });

    expect(await samplesOf(tisha, "delete")).toEqual(none);
    expect(await listOf(tisha)).toEqual([{ ...own, project: null }]);
    expect(await projectsOf(tisha)).toEqual([ownProject]);
    expect(await habitsOf(tisha)).toEqual([ownHabit]);
    expect(await moneyOf(tisha)).toMatchObject({ spent: 300, income: 0, budget: 700, hasSamples: false });
    expect((await moneyOf(tisha, "2026-11")).budget).toBeNull();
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

  it("brings only the parts that are missing, and leaves an own budget", async () => {
    const tisha = await signedIn(app, auth, "tisha");
    const before = await listOf(tisha);
    for (const { id } of await habitsOf(tisha)) await tisha.send("delete", `/habits/${id}`);
    expect(await samplesOf(tisha)).toEqual({ ...all, habits: 0 });
    expect(await samplesOf(tisha, "post")).toEqual(all);
    expect(await listOf(tisha)).toEqual(before);

    await samplesOf(tisha, "delete");
    await tisha.send("put", "/money/budgets/2026-12", { amount: 700, currency: "BDT" });
    await samplesOf(tisha, "post");
    expect(await moneyOf(tisha)).toMatchObject({ budget: 700, spent: 1_435_000 });
  });

  it("does not use up the new things of a day", async () => {
    const nadia = await visitor();
    const add = () => nadia.send("post", "/todos", { title: "One of 60" });
    for (let index = 0; index < 59; index += 1) expect((await add()).status).toBe(201);
    for (let index = 0; index < 3; index += 1) {
      await samplesOf(nadia, "delete");
      await samplesOf(nadia, "post");
    }
    expect((await add()).status).toBe(201);
    expect((await add()).status).toBe(429);
  });
});

it("the export has everything: also each day of a habit, and money in every currency", async () => {
  const tisha = await signedIn(app, auth, "tisha");
  await tisha.send("post", "/money/entries", { kind: "income", amount: 1, currency: "USD", day: "2026-12-31", note: "In dollars" });
  const { todos, projects, categories, habits, money } = exportSchema.parse((await tisha.send("get", "/me/export")).body);
  expect([todos.length, projects.length, categories.sort()]).toEqual([25, 2, ["Health", "Home", "Study", "Work"]]);
  expect(todos.find(({ title }) => title === "Return the library books")?.completedAt).toBe("2026-12-23T06:00:00.000Z");
  expect(habits.map(({ name, goal, days }) => [name, goal, days.length])).toEqual([["Read 20 minutes", 1, 33], ["Walk 30 minutes", 1, 12], ["Drink 8 glasses", 8, 13]]);
  expect([money.entries.length, money.entries.find(({ currency }) => currency === "USD")?.note]).toEqual([47, "In dollars"]);
  expect(money.budgets).toEqual([{ month: "2026-07", amount: 2_000_000, currency: "BDT" }]);
  expect(money.categories.map(({ name }) => name).sort()).toEqual(["Food", "Fun", "Phone and internet", "Rent", "Salary", "Transport"]);
});
