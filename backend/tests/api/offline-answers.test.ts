import type { Server } from "node:http";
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
import { OfflinePhone } from "../helpers/offline-phone.ts";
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
function somethingToDo({ one, upTo, chance }: Dice, phone: OfflinePhone) {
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

  return one([
    () => phone.change("todo.add", newId(), { title: one(words), ...due, projectId: project, categoryId: categoryOf("todo"), steps: [step(), step()] }),
    () => phone.change("todo.add", newId(), { title: one(words), ...due }),
    () => todo && phone.change("todo.change", todo, chance(0.5) ? { title: one(words), ...due } : { projectId: project, categoryId: categoryOf("todo") }),
    () => todo && phone.change("todo.change", todo, { steps: [...todos.get(todo)!.steps.slice(1).map(({ id, title }) => ({ id, title })), step()] }),
    () => todo && phone.change("todo.done", todo, { isDone: true }),
    () => todo && phone.change("todo.done", todo, { isDone: true }),
    () => todo && phone.change("todo.done", todo, { isDone: false }),
    () => todo && todos.get(todo)!.steps[0] && phone.change("todo.step", todo, { stepId: todos.get(todo)!.steps[0]!.id, isDone: chance(0.6) }),
    () => todo && chance(0.3) && phone.change("todo.remove", todo, {}),
    () => phone.change("project.add", newId(), { name: one(words), deadline: dueDay }),
    () => project && phone.change("project.change", project, one([{ isFinished: chance(0.5) }, { name: one(words) }, { deadline: dueDay }])),
    () => project && chance(0.3) && phone.change("project.remove", project, { todos: one(["keep", "delete"] as const) }),
    () => phone.change("habit.add", newId(), { name: one(words), goal: one([1, 1, 3]) }),
    () => habit && phone.change("habit.tick", habit, { day, isDone: chance(0.8) }),
    () => habit && phone.change("habit.tick", habit, { day, isDone: true }),
    () => habit && phone.change("habit.tap", habit, { day, add: one([1, 1, -1] as const) }),
    () => habit && phone.change("habit.change", habit, one([{ isStopped: chance(0.4) }, { goal: 1 + upTo(3) }, { name: one(words) }])),
    () => habit && chance(0.2) && phone.change("habit.remove", habit, {}),
    () => phone.change("entry.add", newId(), { kind: "spending", ...spent, categoryId: categoryOf("spending") }),
    () => phone.change("entry.add", newId(), { kind: "income", ...spent, categoryId: categoryOf("income") }),
    () => entry && phone.change("entry.change", entry, one([{ kind: one(["income", "spending"] as const) }, { amount: 5 + upTo(99) }, { day: spent.day }])),
    () => entry && chance(0.3) && phone.change("entry.remove", entry, {}),
    () => phone.change("budget.set", newId(), { month: monthAfter(monthOf(today), -upTo(3)), currency: "BDT", amount: one([null, 5000, 800]) }),
    () => phone.change("category.add", newId(), { name: `${one(words)} ${upTo(99)}`, kind: one(["todo", "spending", "income"] as const) }),
    () => category && phone.change("category.rename", category, { name: `${one(words)} ${upTo(99)}` }),
    () => category && chance(0.3) && phone.change("category.remove", category, {}),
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
async function expectSamePages(phone: OfflinePhone, web: Device) {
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
  expect(sorted(calendarAnswer(data, from, to))).toEqual(await ask(`/calendar?from=${from}&to=${to}`));
  expect(sorted(searchAnswer(data, viewer, "r"))).toEqual(await ask("/search?text=r"));
  const [project] = data.projects.keys();
  if (project) expect(sorted(projectAnswer(data, project))).toEqual(await ask(`/projects/${project}`));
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
    const phones = [new OfflinePhone(await signedIn(app, auth, "tisha", openPhone(app))), new OfflinePhone(await signedIn(app, auth, "tisha", openPhone(app)))];
    for (const phone of phones) await phone.sync();

    for (let round = 0; round < 12; round += 1) {
      // One phone alone: what it shows before is what the API makes out of it.
      const alone = random.one(phones);
      await alone.sync();
      for (let count = 0; count < 12; count += 1) {
        doSomething(alone);
        passTime();
      }
      const shown = alone.shown;
      const results = await alone.sync();
      expect(results.filter(({ result }) => result !== "saved")).toEqual([]);
      expect(alone.saved).toEqual(shown);

      // Both at once, without knowing of each other. Some of it can be refused, like the same name for two categories.
      for (let count = 0; count < 12; count += 1) {
        doSomething(random.one(phones));
        passTime();
      }
      for (const phone of [...phones, ...phones]) {
        const all = await phone.sync();
        expect(all.filter(({ result }) => result === "failed")).toEqual([]);
      }
      expect(phones[0]!.saved).toEqual(phones[1]!.saved);
      await expectSamePages(phones[0]!, web);
    }

    function doSomething(phone: OfflinePhone) {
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
