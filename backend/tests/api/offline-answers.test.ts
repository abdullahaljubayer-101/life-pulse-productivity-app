import { mkdtemp, rm } from "node:fs/promises";
import type { Server } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { INestApplication } from "@nestjs/common";
import {
  addDays,
  calendarAnswer,
  categoriesAnswer,
  dayIn,
  daysToTick,
  habitsAnswer,
  homeAnswer,
  moneyAnswer,
  monthAfter,
  monthOf,
  newId,
  projectAnswer,
  projectsAnswer,
  searchAnswer,
  todosAnswer,
  type ChangeKind,
  type InputOf,
  type Profile,
  type RepeatChoice,
  type Viewer,
} from "@life-pulse/shared";
import type { Kysely } from "kysely";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { MemoryAuthProvider } from "../../src/adapters/memory/auth-provider.ts";
import { createMemoryDatabase } from "../../src/adapters/memory/database.ts";
import { createPostgresDatabase } from "../../src/adapters/postgres/database.ts";
import { migrateToLatest } from "../../src/adapters/postgres/migrator.ts";
import type { Tables } from "../../src/adapters/postgres/schema.ts";
import type { Database } from "../../src/ports/database.ts";
import { createPgliteKysely, emptyAllTables } from "../helpers/databases.ts";
import { openPhone, type Device } from "../helpers/devices.ts";
import { RealPhone } from "../helpers/real-phone.ts";
import { signedIn } from "../helpers/signed-in.ts";
import { startApp } from "../helpers/start-app.ts";

// The phone works out every page itself. So this lets two devices do hundreds of things at random, and looks after each
// sync if the phone shows the same as the API would answer. Each seed is another life, and always the same one.

const timeZone = "Asia/Dhaka";
/** A small generator with a seed, because `Math.random` has none. */
function dice(seed: number) {
  let state = seed;
  const next = () => {
    state = (state * 1_103_515_245 + 12_345) % 2 ** 31;
    return state / 2 ** 31;
  };
  const upTo = (count: number) => Math.floor(next() * count);
  return { upTo, chance: (share: number) => next() < share, one: <One>(from: readonly One[]): One => from[upTo(from.length)]! };
}
type Dice = ReturnType<typeof dice>;

const words = ["Milk", "Rent", "Walk", "Shop", "Trip", "Read"];
const repeats: (RepeatChoice | null)[] = [
  null,
  { every: "day", until: null },
  { every: "week", weekdays: [1, 3, 6], until: null },
  { every: "month", until: null },
  { every: "year", until: null },
];

/** Something that a person can do with what they see. `null` when there is nothing for it. */
function somethingToDo({ one, upTo, chance }: Dice, phone: RealPhone) {
  const today = dayIn(timeZone, new Date());
  const { todos, projects, habits, categories, entries } = phone.shown;
  const some = (from: Map<string, unknown>) => (from.size === 0 || chance(0.2) ? null : one([...from.keys()]));
  const categoryOf = (kind: string) => some(new Map([...categories].filter(([, category]) => category.kind === kind)));
  const dueDay = chance(0.3) ? null : addDays(today, upTo(12) - 4);
  const due = { dueDay, ...(dueDay && { dueTime: one([null, "09:30"]), reminderMinutes: one([null, 0, 10] as const), repeat: one(repeats) }) };
  const day = one(daysToTick(today));
  const spent = { amount: 1 + upTo(900), currency: one(["BDT", "BDT", "USD"] as const), day: addDays(today, -upTo(50)), note: one(words) };
  const step = () => ({ id: newId(), title: one(words) });
  const todo = some(todos);
  const project = some(projects);
  const habit = some(habits);
  const entry = some(entries);
  const category = some(categories);

  /** Gives the change without doing it. */
  const to = <Kind extends ChangeKind>(kind: Kind, rowId: string, input: InputOf<Kind>) => ({ kind, rowId, input });
  return one([
    () => to("todo.add", newId(), { title: one(words), ...due, projectId: project, categoryId: categoryOf("todo"), steps: [step(), step()] }),
    () => to("todo.add", newId(), { title: one(words), ...due }),
    () => todo && to("todo.change", todo, chance(0.5) ? { title: one(words), ...due } : { projectId: project, categoryId: categoryOf("todo") }),
    () => todo && to("todo.change", todo, { steps: [...todos.get(todo)!.steps.slice(1).map(({ id, title }) => ({ id, title })), step()] }),
    () => todo && to("todo.done", todo, { isDone: true }),
    () => todo && to("todo.done", todo, { isDone: true }),
    () => todo && to("todo.done", todo, { isDone: false }),
    () => todo && todos.get(todo)!.steps[0] && to("todo.step", todo, { stepId: todos.get(todo)!.steps[0]!.id, isDone: chance(0.6) }),
    () => todo && chance(0.3) && to("todo.remove", todo, {}),
    () => to("project.add", newId(), { name: one(words), deadline: dueDay }),
    () => project && to("project.change", project, one([{ isFinished: chance(0.5) }, { name: one(words) }, { deadline: dueDay }])),
    () => project && chance(0.3) && to("project.remove", project, { todos: one(["keep", "delete"] as const) }),
    () => to("habit.add", newId(), { name: one(words), goal: one([1, 1, 3]) }),
    () => habit && to("habit.tick", habit, { day, isDone: chance(0.8) }),
    () => habit && to("habit.tick", habit, { day, isDone: true }),
    () => habit && to("habit.tap", habit, { day, add: one([1, 1, -1] as const) }),
    () => habit && to("habit.change", habit, one([{ isStopped: chance(0.4) }, { goal: 1 + upTo(3) }, { name: one(words) }])),
    () => habit && chance(0.2) && to("habit.remove", habit, {}),
    () => to("entry.add", newId(), { kind: "spending", ...spent, categoryId: categoryOf("spending") }),
    () => to("entry.add", newId(), { kind: "income", ...spent, categoryId: categoryOf("income") }),
    () => entry && to("entry.change", entry, one([{ kind: one(["income", "spending"] as const) }, { amount: 5 + upTo(99) }, { day: spent.day }])),
    () => entry && chance(0.3) && to("entry.remove", entry, {}),
    () => to("budget.set", newId(), { month: monthAfter(monthOf(today), -upTo(3)), currency: "BDT", amount: one([null, 5000, 800]) }),
    () => to("category.add", newId(), { name: `${one(words)} ${upTo(99)}`, kind: one(["todo", "spending", "income"] as const) }),
    () => category && to("category.rename", category, { name: `${one(words)} ${upTo(99)}` }),
    () => category && chance(0.3) && to("category.remove", category, {}),
  ])();
}

const byId = <One extends { id: string }>(rows: One[]) => [...rows].sort((a, b) => (a.id < b.id ? -1 : 1));
/** The apps sort these lists themselves, so their order says nothing. */
const sorted = (answer: unknown): unknown =>
  Object.fromEntries(
    Object.entries(answer as Record<string, unknown>).map(([name, value]) => [
      name,
      Array.isArray(value) && ["todos", "projects", "entries", "habits"].includes(name) ? byId(value as { id: string }[]) : value,
    ]),
  );

/** Every page of the phone next to the answer of the API. */
async function expectSamePages(phone: RealPhone, web: Device) {
  const ask = async (path: string) => sorted((await web.send("get", path)).body);
  const now = new Date();
  const today = dayIn(timeZone, now);
  const viewer: Viewer = { timeZone, currency: "BDT", now };
  const data = phone.shown;
  expect(sorted(homeAnswer(data, viewer))).toEqual(await ask("/home"));
  expect(sorted(todosAnswer(data, viewer))).toEqual(await ask("/todos"));
  expect(sorted(projectsAnswer(data))).toEqual(await ask("/projects"));
  expect(sorted(habitsAnswer(data, viewer))).toEqual(await ask("/habits"));
  expect(categoriesAnswer(data)).toEqual((await web.send("get", "/categories")).body);
  for (const month of [monthOf(today), monthAfter(monthOf(today), -1)]) {
    expect(sorted(moneyAnswer(data, viewer, month))).toEqual(await ask(`/money/months/${month}`));
  }
  const [from, to] = [addDays(today, -20), addDays(today, 20)];
  expect(sorted(calendarAnswer(data, viewer, from, to))).toEqual(await ask(`/calendar?from=${from}&to=${to}`));
  expect(sorted(searchAnswer(data, viewer, "r"))).toEqual(await ask("/search?text=r"));
  const [project] = data.projects.keys();
  if (project) expect(sorted(projectAnswer(data, viewer, project))).toEqual(await ask(`/projects/${project}`));
}

describe.each(["memory", "Postgres"])("two devices with the database in %s", (kind) => {
  let app: INestApplication<Server>;
  let db: Kysely<Tables>;
  beforeAll(async () => {
    if (kind === "memory") return;
    db = createPgliteKysely();
    await migrateToLatest(db);
  });
  afterAll(() => db?.destroy());
  afterEach(async () => {
    vi.useRealTimers();
    await app.close();
  });

  async function openDatabase(): Promise<Database> {
    if (kind === "memory") return createMemoryDatabase();
    await emptyAllTables(db);
    return { ...createPostgresDatabase(db), close: () => Promise.resolve() };
  }

  it.each([1, 2, 3, 4, 5, 6])("show the same as the API after everything that they do, life %i", { timeout: 60_000 }, async (seed) => {
    const random = dice(seed * 7919);
    vi.useFakeTimers({ toFake: ["Date"], now: new Date("2027-01-27T04:00:00Z") });
    const auth = new MemoryAuthProvider();
    app = await startApp({ database: await openDatabase(), auth });
    const web = await signedIn(app, auth, "tisha");
    await web.send("delete", "/me/sample-data");
    const { profile } = (await web.send("get", "/session")).body as { profile: Profile };
    const folder = await mkdtemp(join(tmpdir(), "phone-"));
    const phones: RealPhone[] = [];
    for (const name of ["one", "two"]) {
      phones.push(new RealPhone(await signedIn(app, auth, "tisha", openPhone(app)), join(folder, name), profile));
    }
    for (const phone of phones) await phone.loop.now();

    for (let round = 0; round < 12; round += 1) {
      // One phone alone: what it shows before is what the API makes out of it.
      const alone = random.one(phones);
      await alone.loop.now();
      for (let count = 0; count < 12; count += 1) {
        doSomething(alone);
        passTime();
      }
      const { shown } = alone;
      await alone.loop.now();
      expect(alone.notSaved).toEqual([]);
      expect(alone.file.saved()).toEqual(shown);

      // Both at once, without knowing of each other. Some of it can be refused, like the same name for two categories.
      for (let count = 0; count < 12; count += 1) {
        doSomething(random.one(phones));
        passTime();
        // The app is closed in between, and the internet stops at the worst moment.
        if (random.chance(0.1)) random.one(phones).restart();
        if (random.chance(0.1)) {
          const unlucky = random.one(phones);
          unlucky.internet = "stops before the answer";
          await expect(unlucky.loop.now()).rejects.toThrow();
          unlucky.internet = "on";
        }
      }
      for (const phone of [...phones, ...phones]) await phone.loop.now();
      for (const phone of phones) {
        expect(phone.waiting).toBe(0);
        for (const one of phone.notSaved) phone.plans.forget(one);
        expect(phone.shown).toEqual(phones[0]!.shown);
        expect(phone.file.saved()).toEqual(phone.shown);
      }
      await expectSamePages(phones[0]!, web);
    }
    for (const phone of phones) phone.close();
    await rm(folder, { recursive: true });

    function doSomething(phone: RealPhone) {
      const change = somethingToDo(random, phone);
      if (!change) return;
      try {
        phone.do(change.kind, change.input, change.rowId);
      } catch (error) {
        // The phone knows the rules, and says no by itself.
        expect(error).toHaveProperty("name", "ApiError");
      }
    }
    function passTime() {
      vi.setSystemTime(Date.now() + 1000 + random.upTo(random.chance(0.1) ? 20 * 60 * 60_000 : 10 * 60_000));
    }
  });
});
