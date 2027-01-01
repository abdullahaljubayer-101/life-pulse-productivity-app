import type { Server } from "node:http";
import { Logger, type INestApplication } from "@nestjs/common";
import { newId, nextIdOf, syncAnswerSchema, type Home } from "@life-pulse/shared";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MemoryAuthProvider } from "../../src/adapters/memory/auth-provider.ts";
import { createMemoryDatabase } from "../../src/adapters/memory/database.ts";
import type { Database } from "../../src/ports/database.ts";
import { openPhone, refusalOf, type Device } from "../helpers/devices.ts";
import { aStoredEntry } from "../helpers/money.ts";
import { OfflinePhone } from "../helpers/offline-phone.ts";
import { signedIn } from "../helpers/signed-in.ts";
import { startApp } from "../helpers/start-app.ts";
import { aTodo } from "../helpers/todos.ts";

/** Sunday, 31 January 2027, 6 pm in Dhaka. */
const now = new Date("2027-01-31T12:00:00Z");
const today = "2027-01-31";
const [minute, day] = [60_000, 24 * 60 * 60_000];
const wait = (milliseconds: number) => vi.setSystemTime(Date.now() + milliseconds);

let app: INestApplication<Server>;
let database: Database;
let auth: MemoryAuthProvider;
/** Tisha has the website and a phone. */
let web: Device;
let phone: OfflinePhone;

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["Date"], now });
  [database, auth] = [createMemoryDatabase(), new MemoryAuthProvider()];
  app = await startApp({ database, auth });
  web = await signedIn(app, auth, "tisha");
  await web.send("delete", "/me/sample-data");
  phone = new OfflinePhone(await signedIn(app, auth, "tisha", openPhone(app)));
  await phone.sync();
});
afterEach(async () => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  await app.close();
});

const body = async <Answer>(path: string, device = web) => (await device.send("get", path)).body as Answer;
const todos = async () => (await body<Home & { todos: { id: string; title: string; project: { name: string } | null }[] }>("/todos")).todos;
const habit = (id: string) => body<{ days: { day: string; count: number; goal: number }[]; stoppedAt: string | null }>(`/habits/${id}`);
const countOn = async (id: string, on = today) => (await habit(id)).days.find((one) => one.day === on)?.count;
const addOnWeb = async (path: string, input: object) => ((await web.send("post", path, input)).body as { id: string }).id;
const saved = (count = 1) => Array.from({ length: count }, () => expect.objectContaining({ result: "saved" }) as unknown);

describe("a phone that was without internet", () => {
  it("brings everything to the website, in the order in which it was done", async () => {
    const project = phone.do("project.add", { name: "Trip" });
    const category = phone.do("category.add", { name: "Travel" });
    const todo = phone.do("todo.add", { title: "Tickets", projectId: project, categoryId: category, steps: [{ id: newId(), title: "Compare" }], dueDay: today });
    phone.do("todo.step", { stepId: phone.shown.todos.get(todo)!.steps[0]!.id, isDone: true }, todo);
    phone.do("todo.change", { title: "Train tickets" }, todo);
    const walk = phone.do("habit.add", { name: "Walk", goal: 3 });
    for (let count = 0; count < 2; count += 1) phone.do("habit.tap", { day: today, add: 1 }, walk);
    phone.do("entry.add", { kind: "spending", amount: 500, currency: "BDT", day: today, note: "Tea" });
    phone.do("budget.set", { month: "2027-01", amount: 9000, currency: "BDT" });

    const { todos: shown } = phone.shown;
    expect(await phone.sync()).toEqual(saved(10));
    expect(phone.saved.todos).toEqual(new Map([...shown].map(([id, one]) => [id, { ...one, changedAt: now.toISOString() }])));
    expect(await todos()).toMatchObject([{ title: "Train tickets", project: { name: "Trip" }, category: { name: "Travel" }, steps: [{ title: "Compare", isDone: true }] }]);
    expect(await countOn(walk)).toBe(2);
    expect((await body<Home>("/home")).money).toMatchObject({ spent: 500, budget: 9000 });
  });

  it("gets only what is new, also from the website and from samples", async () => {
    const kept = await addOnWeb("/todos", { title: "Stays" });
    const gone = await addOnWeb("/todos", { title: "Goes" });
    await phone.sync();
    expect([...phone.saved.todos.keys()].sort()).toEqual([kept, gone].sort());

    await web.send("delete", `/todos/${gone}`);
    await web.send("patch", `/todos/${kept}`, { title: "Stays here" });
    const { rows, deleted, isWhole } = syncAnswerSchema.parse((await phone.ask()).body);
    expect(isWhole).toBe(false);
    expect(Object.values(rows).flat()).toMatchObject([{ id: kept, title: "Stays here" }]);
    expect(deleted).toEqual([{ kind: "todos", key: gone }]);

    await web.send("post", "/me/sample-data");
    await phone.sync();
    expect(phone.saved.habits.size).toBe(3);
    await web.send("delete", "/me/sample-data");
    await phone.sync();
    expect([phone.saved.habits.size, phone.saved.habitDays.size, phone.saved.entries.size, phone.saved.budgets.size]).toEqual([0, 0, 0, 0]);
    expect([...phone.saved.todos.keys()]).toEqual([kept]);
  });

  it("is answered when nothing is new", async () => {
    const { cursor } = phone;
    expect(syncAnswerSchema.parse((await phone.ask()).body)).toMatchObject({ results: [], isWhole: false, deleted: [], hasMore: false, cursor });
  });

  it("counts every change once, also when the answer got lost in the middle", async () => {
    const water = phone.do("habit.add", { name: "Water", goal: 8 });
    for (let count = 0; count < 3; count += 1) phone.do("habit.tap", { day: today, add: 1 }, water);
    const changes = [...phone.waiting];
    // The internet stops after the first two have arrived. The phone has no answer, and sends them all again.
    await phone.ask(changes.slice(0, 2));
    expect(await countOn(water)).toBe(1);
    await phone.ask(changes);
    expect(await countOn(water)).toBe(3);
    await Promise.all([phone.ask(changes), phone.ask(changes)]);
    expect(await phone.sync()).toEqual(saved(4));
    expect(await countOn(water)).toBe(3);

    // Something that was deleted on the website in between does not come back.
    await web.send("delete", `/habits/${water}`);
    await phone.ask(changes);
    expect((await habit(water)).days).toBeUndefined();
  });

  it("can send more than the 120 changes of a minute", async () => {
    const water = phone.do("habit.add", { name: "Water", goal: 99 });
    for (let count = 0; count < 260; count += 1) phone.do("habit.tap", { day: today, add: count % 3 === 2 ? -1 : 1 }, water);
    expect(await phone.sync()).toEqual(saved(261));
    expect(await countOn(water)).toBe(88);
    // The other routes have their own limit, and it is not used up.
    expect((await web.send("patch", `/habits/${water}`, { name: "Drink" })).status).toBe(200);
  });

  it("cannot send more than 100 changes at once, and not more than 20 times a minute", async () => {
    const change = phone.change("todo.add", newId(), { title: "x" });
    expect(refusalOf(await phone.ask(Array.from({ length: 101 }, () => change))).code).toBe("invalid_input");
    wait(minute);
    for (let count = 0; count < 20; count += 1) expect((await phone.ask()).status).toBe(200);
    const refused = await phone.ask();
    expect([refused.status, refusalOf(refused).code, Number(refused.headers["retry-after"])]).toEqual([429, "too_many_requests", 60]);
  });
});

describe("the same thing changed on the phone and on the website", () => {
  it("keeps both changes of different parts, and the newest one of the same part", async () => {
    const id = await addOnWeb("/todos", { title: "First", dueDay: today });
    await phone.sync();
    wait(minute);
    phone.do("todo.change", { title: "From the phone", priority: "high", dueTime: "09:00" }, id);
    wait(minute);
    await web.send("patch", `/todos/${id}`, { title: "From the website", notes: "New" });
    wait(minute);
    phone.do("todo.change", { dueDay: "2027-02-02" }, id);
    await phone.sync();
    expect(await body(`/todos`)).toMatchObject({ todos: [{ title: "From the website", notes: "New", priority: "high", dueDay: "2027-02-02", dueTime: "09:00" }] });
    expect(phone.saved.todos.get(id)).toMatchObject({ title: "From the website", dueDay: "2027-02-02" });
  });

  it("does not take a part for changed that a form only sends along", async () => {
    // The forms of older apps, and of a website that is still open, send everything that stands in them.
    const [project, category, todo, walk, entry] = [
      await addOnWeb("/projects", { name: "Trip" }),
      await addOnWeb("/categories", { name: "Travel" }),
      await addOnWeb("/todos", { title: "Tickets", dueDay: today }),
      await addOnWeb("/habits", { name: "Walk" }),
      await addOnWeb("/money/entries", { kind: "spending", amount: 500, currency: "BDT", day: today }),
    ];
    await phone.sync();
    wait(minute);
    phone.do("project.change", { name: "Long trip" }, project);
    phone.do("category.rename", { name: "Journeys" }, category);
    phone.do("todo.change", { title: "Train tickets" }, todo);
    phone.do("habit.change", { name: "Long walk" }, walk);
    phone.do("entry.change", { amount: 700 }, entry);
    wait(minute);
    await web.send("patch", `/projects/${project}`, { name: "Trip", deadline: "2027-02-20", isFinished: false });
    await web.send("patch", `/categories/${category}`, { name: "Travel" });
    await web.send("patch", `/todos/${todo}`, { title: "Tickets", notes: "New", dueDay: today, priority: "normal", projectId: null });
    await web.send("patch", `/habits/${walk}`, { name: "Walk", goal: 3, unit: "", reminderTime: null, isStopped: false });
    await web.send("patch", `/money/entries/${entry}`, { kind: "spending", amount: 500, note: "Tea", day: today, currency: "BDT", categoryId: null });
    expect(await phone.sync()).toEqual(saved(5));
    expect(phone.saved.projects.get(project)).toMatchObject({ name: "Long trip", deadline: "2027-02-20" });
    expect(phone.saved.categories.get(category)).toMatchObject({ name: "Journeys" });
    expect(phone.saved.todos.get(todo)).toMatchObject({ title: "Train tickets", notes: "New", dueDay: today });
    expect(phone.saved.habits.get(walk)).toMatchObject({ name: "Long walk", goal: 3 });
    expect(phone.saved.entries.get(entry)).toMatchObject({ amount: 700, note: "Tea" });
  });

  it("works in the same way for everything else", async () => {
    const project = await addOnWeb("/projects", { name: "Trip" });
    const walk = await addOnWeb("/habits", { name: "Walk" });
    const category = await addOnWeb("/categories", { name: "Garden" });
    const entry = await addOnWeb("/money/entries", { kind: "spending", amount: 100, currency: "BDT", day: today });
    await phone.sync();
    wait(minute);
    phone.do("project.change", { name: "Phone", deadline: "2027-03-01" }, project);
    phone.do("habit.change", { name: "Phone", unit: "km" }, walk);
    phone.do("category.rename", { name: "Phone" }, category);
    phone.do("entry.change", { note: "Phone", amount: 300 }, entry);
    phone.do("budget.set", { month: "2027-01", amount: 300, currency: "BDT" });
    phone.do("habit.tick", { day: today, isDone: true }, walk);
    wait(minute);
    await web.send("patch", `/projects/${project}`, { name: "Web" });
    await web.send("patch", `/habits/${walk}`, { name: "Web" });
    await web.send("patch", `/categories/${category}`, { name: "Web" });
    await web.send("patch", `/money/entries/${entry}`, { note: "Web" });
    await web.send("put", "/money/budgets/2027-01", { amount: 500, currency: "BDT" });
    await web.send("put", `/habits/${walk}/days/${today}`, { isDone: false });
    await phone.sync();

    expect(phone.saved.projects.get(project)).toMatchObject({ name: "Web", deadline: "2027-03-01" });
    expect(phone.saved.habits.get(walk)).toMatchObject({ name: "Web", unit: "km" });
    expect(phone.saved.categories.get(category)).toMatchObject({ name: "Web" });
    expect(phone.saved.entries.get(entry)).toMatchObject({ note: "Web", amount: 300 });
    expect((await body<Home>("/home")).money.budget).toBe(500);
    expect(await countOn(walk)).toBe(0);
  });

  it("counts the taps of both", async () => {
    const water = await addOnWeb("/habits", { name: "Water", goal: 8 });
    await phone.sync();
    phone.do("habit.tap", { day: today, add: 1 }, water);
    await web.send("post", `/habits/${water}/days/${today}/taps`, { tapId: newId(), add: 1 });
    phone.do("habit.tap", { day: today, add: 1 }, water);
    await phone.sync();
    expect(await countOn(water)).toBe(3);
  });

  it("lets a to-do that repeats come again only once", async () => {
    const id = await addOnWeb("/todos", { title: "Plants", dueDay: today, repeat: { every: "day", until: null }, steps: [{ title: "Water" }] });
    await phone.sync();
    phone.do("todo.done", { isDone: true }, id);
    // On the phone, the next one is there at once, and can be changed.
    const next = nextIdOf(id);
    phone.do("todo.change", { title: "Plants at home" }, next);
    phone.do("todo.step", { stepId: phone.shown.todos.get(next)!.steps[0]!.id, isDone: true }, next);
    wait(minute);
    await web.send("put", `/todos/${id}/done`);
    expect(await phone.sync()).toEqual(saved(3));
    const open = (await todos()).filter((todo) => todo.id !== id);
    expect(open).toMatchObject([{ id: next, title: "Plants at home", dueDay: "2027-02-01", steps: [{ title: "Water", isDone: true }] }]);
  });

  it("does not bring back what was deleted, and leaves no project that is gone", async () => {
    const [project, todo] = [await addOnWeb("/projects", { name: "Trip" }), await addOnWeb("/todos", { title: "Goes" })];
    const garden = await addOnWeb("/categories", { name: "Garden" });
    await phone.sync();
    phone.do("todo.change", { title: "Late" }, todo);
    phone.do("todo.done", { isDone: true }, todo);
    const added = phone.do("todo.add", { title: "Seeds", projectId: project, categoryId: garden });
    await web.send("delete", `/todos/${todo}`);
    await web.send("delete", `/projects/${project}`);
    await web.send("delete", `/categories/${garden}`);
    expect(await phone.sync()).toEqual(saved(3));
    expect(await todos()).toMatchObject([{ id: added, title: "Seeds", project: null, category: null }]);
    expect([...phone.saved.todos.keys()]).toEqual([added]);
  });

  it("only deletes the to-dos of a project that the person could see", async () => {
    const project = await addOnWeb("/projects", { name: "Trip" });
    await addOnWeb("/todos", { title: "Old", projectId: project });
    await phone.sync();
    wait(minute);
    phone.do("project.remove", { todos: "delete" }, project);
    wait(minute);
    await addOnWeb("/todos", { title: "Later", projectId: project });
    await phone.sync();
    expect(await todos()).toMatchObject([{ title: "Later", project: null }]);
  });

  it("puts a tick into the streak in which it was made", async () => {
    const read = await addOnWeb("/habits", { name: "Read" });
    await phone.sync();
    phone.do("habit.tick", { day: today, isDone: true }, read);
    wait(minute);
    await web.send("patch", `/habits/${read}`, { isStopped: true });
    await phone.sync();
    // It was still running at that moment.
    expect(await countOn(read)).toBe(1);

    wait(minute);
    expect(() => phone.do("habit.tick", { day: today, isDone: false }, read)).toThrow("This habit is stopped.");
    await web.send("patch", `/habits/${read}`, { isStopped: false });
    expect(await habit(read)).toMatchObject({ stoppedAt: null, longestStreak: 1 });
  });
});

describe("a change that the API refuses", () => {
  it("does not hold up the others, and says why", async () => {
    await addOnWeb("/categories", { name: "Garden" });
    const category = phone.do("category.add", { name: "garden" });
    const todo = phone.do("todo.add", { title: "Seeds", categoryId: category });
    const refused = { code: "invalid_input", message: "You have a category with this name already.", result: "refused" };
    expect(await phone.sync()).toEqual([expect.objectContaining(refused), ...saved()]);
    expect(await todos()).toMatchObject([{ id: todo, category: null }]);
  });

  it("keeps the later changes of a new thing with it, and all of them work the next time", async () => {
    for (let count = 0; count < 20; count += 1) await addOnWeb("/habits", { name: `Habit ${count}` });
    const walk = phone.do("habit.add", { name: "Walk" });
    phone.do("habit.tick", { day: today, isDone: true }, walk);
    phone.do("habit.change", { name: "Long walk" }, walk);
    phone.do("todo.add", { title: "Goes on" });
    const changes = [...phone.waiting];
    const results = await phone.sync();
    // The two others are not in the answer, so the phone knows that they have not counted.
    expect(results).toEqual([expect.objectContaining({ id: changes[0]!.id, result: "refused" }), { id: changes[3]!.id, result: "saved" }]);

    const [{ id }] = (await body<{ habits: { id: string }[] }>("/habits")).habits as [{ id: string }];
    await web.send("delete", `/habits/${id}`);
    phone.waiting = changes.slice(0, 3);
    expect(await phone.sync()).toEqual(saved(3));
    expect(await habit(walk)).toMatchObject({ name: "Long walk", longestStreak: 1 });
  });

  it("keeps the next to-do with the one that it comes after", async () => {
    const id = phone.do("todo.add", { title: "Plants", dueDay: today, repeat: { every: "day", until: null } });
    for (let count = 0; count < 299; count += 1) phone.do("todo.add", { title: `${count}` });
    phone.do("todo.done", { isDone: true }, id);
    phone.do("todo.change", { title: "Plants tomorrow" }, nextIdOf(id));
    const results = await phone.sync();
    expect(results.slice(0, -1)).toEqual(saved(300));
    const message = "You have added or changed very much on this day. Please try again tomorrow.";
    expect(results.at(-1)).toMatchObject({ result: "refused", code: "too_many_requests", message });
    expect(phone.saved.todos.has(nextIdOf(id))).toBe(false);
    expect(phone.saved.todos.get(id)!.completedAt).toBeNull();
  });

  it("is told apart from a problem of the API, which comes again later", async () => {
    vi.spyOn(Logger.prototype, "error").mockReturnValue();
    const first = phone.do("todo.add", { title: "First" });
    phone.do("todo.add", { title: "Second" });
    const change = vi.spyOn(database, "change").mockRejectedValueOnce(new Error("The connection is gone"));
    const changes = [...phone.waiting];
    const answer = syncAnswerSchema.parse((await phone.ask(changes)).body);
    expect(answer.results).toEqual([{ id: changes[0]!.id, result: "failed" }]);
    change.mockRestore();
    expect(await phone.sync()).toEqual(saved(2));
    expect((await todos()).map(({ id }) => id)).toContain(first);
  });

  it("can be one that a newer app has made", async () => {
    const answer = await phone.ask([{ id: newId(), kind: "dream.add" }, phone.change("todo.add", newId(), { title: "Works" })]);
    expect(syncAnswerSchema.parse(answer.body).results).toMatchObject([{ result: "refused", code: "invalid_input" }, { result: "saved" }]);
  });
});

describe("a change that comes late", () => {
  it("counts for the day on which it was made, over midnight and over the end of a month", async () => {
    const walk = phone.do("habit.add", { name: "Walk" });
    phone.do("habit.tick", { day: today, isDone: true }, walk);
    const repeats = phone.do("todo.add", { title: "Rent", dueDay: today, repeat: { every: "month", until: null } });
    phone.do("budget.set", { month: "2027-01", amount: 1000, currency: "BDT" });
    wait(day);
    phone.do("habit.tick", { day: "2027-02-01", isDone: true }, walk);
    phone.do("entry.add", { kind: "spending", amount: 100, currency: "BDT", day: "2027-02-01" });
    phone.do("todo.done", { isDone: true }, repeats);
    // Three weeks later, the days can no longer be changed on the website.
    wait(21 * day);
    expect(await phone.sync()).toEqual(saved(7));
    expect(phone.saved.habitDays.get(walk)!.size).toBe(2);
    expect(await body(`/habits/${walk}`)).toMatchObject({ longestStreak: 2 });
    expect(await body(`/money/months/2027-02`)).toMatchObject({ spent: 100, budget: 1000 });
    expect((await todos()).map((todo) => todo)).toMatchObject([{ id: nextIdOf(repeats), dueDay: "2027-02-28" }]);
    expect((await web.send("put", `/habits/${walk}/days/2027-02-01`, { isDone: false })).status).toBe(400);
  });

  it("is refused after 60 days", async () => {
    phone.do("todo.add", { title: "Old" });
    wait(2 * minute);
    phone.do("todo.add", { title: "Just in time" });
    wait(60 * day - minute);
    // By now, the login has ended too.
    await signedIn(app, auth, "tisha", phone.device);
    const [old, inTime] = await phone.sync();
    expect(old).toMatchObject({ result: "refused", code: "too_old", message: expect.stringContaining("more than 60 days") as unknown });
    expect(inTime).toMatchObject({ result: "saved" });
  });

  it("is answered as saved after 60 days too, when it has counted before", async () => {
    const walk = phone.do("habit.add", { name: "Walk", goal: 5 });
    phone.do("habit.tap", { day: today, add: 1 }, walk);
    // A backup of the phone is made now, and comes back after two months.
    const backup = [...phone.waiting];
    await phone.sync();
    wait(65 * day);
    await signedIn(app, auth, "tisha", phone.device);
    expect((await phone.ask(backup)).body).toMatchObject({ results: saved(2) });
    const other = new OfflinePhone(await signedIn(app, auth, "tisha", openPhone(app)));
    await other.sync();
    expect([...other.saved.habitDays.get(walk)!.values()]).toMatchObject([{ day: today, count: 1 }]);
  });

  it("has the right time also when the clock of the phone is wrong", async () => {
    phone.clockError = 90 * day;
    const ahead = phone.do("todo.add", { title: "Ahead" });
    phone.clockError = -400 * day;
    const behind = phone.change("todo.add", newId(), { title: "Behind" });
    await phone.ask([behind]);
    phone.clockError = 90 * day;
    wait(minute);
    await phone.sync();
    expect(phone.saved.todos.get(ahead)!.createdAt).toBe(now.toISOString());
    expect(phone.saved.todos.get(behind.rowId)!.createdAt).toBe(now.toISOString());

    // Somebody has set the clock right in between. Nothing is ever saved for a moment that is still to come.
    const later = phone.do("todo.add", { title: "Later" });
    phone.clockError = 0;
    await phone.sync();
    expect(phone.saved.todos.get(later)!.createdAt).toBe(new Date().toISOString());
  });
});

describe("a phone that starts from the beginning", () => {
  it("gets everything in parts, and nothing else", async () => {
    const owner = (await database.repositories.users.find((await body<{ id: string }>("/me")).id))!;
    await database.repositories.todos.add(Array.from({ length: 700 }, () => aTodo(owner, { completedAt: now })));
    await database.repositories.money.add(Array.from({ length: 1000 }, () => aStoredEntry(owner)));

    const fresh = new OfflinePhone(phone.device);
    const ask = vi.spyOn(fresh, "ask");
    await fresh.sync();
    expect(ask.mock.calls.length).toBe(4);
    expect([fresh.saved.todos.size, fresh.saved.entries.size]).toEqual([700, 1000]);
    // The phone from before is as far with its own way.
    await phone.sync();
    expect(phone.saved).toEqual(fresh.saved);
  });

  it("is also one that was away for so long that the marks are gone, or that knows more than the API", async () => {
    const gone = await addOnWeb("/todos", { title: "Goes" });
    const kept = await addOnWeb("/todos", { title: "Stays" });
    await phone.sync();
    await web.send("delete", `/todos/${gone}`);
    // The database in memory makes the mark when somebody asks.
    await database.repositories.sync.state((await body<{ id: string }>("/me")).id);
    await database.repositories.sync.forgetDeletions(new Date(Date.now() + minute));
    await phone.sync();
    expect([...phone.saved.todos.keys()]).toEqual([kept]);

    for (const cursor of ["999999", "nonsense", "3:99999:todos:", "1:2:dreams:"]) {
      expect(syncAnswerSchema.parse((await phone.ask([], cursor)).body).isWhole).toBe(true);
    }
  });
});

describe("other people", () => {
  it("never see or change anything of this person", async () => {
    const mine = phone.do("todo.add", { title: "Mine" });
    await phone.sync();
    const rafi = new OfflinePhone(await signedIn(app, auth, "rafi", openPhone(app)));
    await rafi.device.send("delete", "/me/sample-data");
    await rafi.sync();
    expect(rafi.saved.todos.size).toBe(0);
    const changes = [rafi.change("todo.change", mine, { title: "Stolen" }), rafi.change("todo.remove", mine, {}), rafi.change("todo.add", mine, { title: "Taken" })];
    expect(syncAnswerSchema.parse((await rafi.ask(changes)).body).results).toEqual(saved(3));
    await phone.sync();
    expect(phone.saved.todos.get(mine)).toMatchObject({ title: "Mine" });
    // A cursor is no key: it says how far somebody is, and nothing about whom.
    expect(syncAnswerSchema.parse((await rafi.ask([], phone.cursor)).body).rows.todos).toEqual([]);
  });

  it("have to be signed in", async () => {
    const stranger = new OfflinePhone(openPhone(app));
    expect(refusalOf(await stranger.ask()).code).toBe("not_signed_in");
  });
});
