import { copyFileSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { mkdtemp, rm } from "node:fs/promises";
import type { Server } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Logger, type INestApplication } from "@nestjs/common";
import {
  PhoneFile,
  addDays,
  habitAnswer,
  homeAnswer,
  isBrokenFile,
  moneyAnswer,
  newId,
  nextIdOf,
  rescue,
  todosAnswer,
  type Habit,
  type Home,
  type Profile,
  type Todo,
} from "@life-pulse/shared";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MemoryAuthProvider } from "../../src/adapters/memory/auth-provider.ts";
import { createMemoryDatabase } from "../../src/adapters/memory/database.ts";
import type { Database } from "../../src/ports/database.ts";
import { openPhone, type Device } from "../helpers/devices.ts";
import { phoneSql } from "../helpers/phone-sql.ts";
import { RealPhone } from "../helpers/real-phone.ts";
import { signedIn } from "../helpers/signed-in.ts";
import { startApp } from "../helpers/start-app.ts";

// The file of the phone, its waiting list and the loop that sends it: the real code of the app with the real API.

/** Sunday, 31 January 2027, 6 pm in Dhaka. */
const now = new Date("2027-01-31T12:00:00Z");
const today = "2027-01-31";
const [minute, day] = [60_000, 24 * 60 * 60_000];
const wait = (milliseconds: number) => vi.setSystemTime(Date.now() + milliseconds);

let app: INestApplication<Server>;
let database: Database;
let auth: MemoryAuthProvider;
let folder: string;
let web: Device;
let phone: RealPhone;
let tisha: Profile;

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["Date"], now });
  folder = await mkdtemp(join(tmpdir(), "phone-"));
  [database, auth] = [createMemoryDatabase(), new MemoryAuthProvider()];
  app = await startApp({ database, auth });
  web = await signedIn(app, auth, "tisha");
  await web.send("delete", "/me/sample-data");
  tisha = (await body<{ profile: Profile }>("/session")).profile;
  phone = new RealPhone(await signedIn(app, auth, "tisha", openPhone(app)), join(folder, "file"), tisha);
});
afterEach(async () => {
  phone.close();
  vi.useRealTimers();
  vi.restoreAllMocks();
  await app.close();
  await rm(folder, { recursive: true });
});

const body = async <Answer>(path: string) => (await web.send("get", path)).body as Answer;
const titles = async () => (await body<{ todos: Todo[] }>("/todos")).todos.map(({ title }) => title).sort();
const addOnWeb = async (path: string, input: object) => ((await web.send("post", path, input)).body as { id: string }).id;
const countOn = async (id: string, on = today) => (await body<Habit>(`/habits/${id}`)).days.find((one) => one.day === on)?.count;
const viewer = () => ({ timeZone: "Asia/Dhaka", currency: "BDT" as const, now: new Date() });

describe("the file on the phone", () => {
  it("shows nothing until the API has given everything once", async () => {
    await addOnWeb("/todos", { title: "From the website" });
    expect(phone.plans.getState().data).toBeNull();
    await phone.loop.now();
    expect([...phone.shown.todos.values()].map(({ title }) => title)).toEqual(["From the website"]);
  });

  it("keeps everything when the app is closed without internet, and sends it later", async () => {
    await addOnWeb("/todos", { title: "There before" });
    await phone.loop.now();
    phone.internet = "off";
    const walk = phone.do("habit.add", { name: "Walk", goal: 3 });
    phone.do("habit.tap", { day: today, add: 1 }, walk);
    phone.restart();
    phone.do("habit.tap", { day: today, add: 1 }, walk);
    phone.do("todo.add", { title: "Made offline" });
    const before = phone.shown;
    phone.restart();
    expect(phone.shown).toEqual(before);
    expect(phone.waiting).toBe(4);
    await expect(phone.loop.now()).rejects.toThrow("The server cannot be reached");
    expect(phone.waiting).toBe(4);

    phone.internet = "on";
    await phone.loop.now();
    expect(phone.waiting).toBe(0);
    expect(await countOn(walk)).toBe(2);
    expect(await titles()).toEqual(["Made offline", "There before"]);
  });

  it("counts nothing twice and loses nothing when the internet stops before the answer", async () => {
    await phone.loop.now();
    const walk = phone.do("habit.add", { name: "Walk", goal: 9 });
    for (let count = 0; count < 3; count += 1) phone.do("habit.tap", { day: today, add: 1 }, walk);
    phone.internet = "stops before the answer";
    await expect(phone.loop.now()).rejects.toThrow();
    // The API has them, but the phone does not know that, and starts again.
    expect(await countOn(walk)).toBe(3);
    phone.restart();
    expect(phone.waiting).toBe(4);
    phone.do("habit.tap", { day: today, add: 1 }, walk);
    phone.internet = "on";
    await phone.loop.now();
    expect(await countOn(walk)).toBe(4);
    expect(habitAnswer(phone.shown, viewer(), walk)).toEqual({ habits: [await body(`/habits/${walk}`)] });
  });

  it("is never half written when the phone stops in the middle", async () => {
    await phone.loop.now();
    for (let stopAt = 1, isThrough = false; !isThrough; stopAt += 1) {
      const walk = phone.do("habit.add", { name: `Walk ${stopAt}`, goal: 9 });
      phone.do("habit.tap", { day: today, add: 1 }, walk);
      const run = phone.sql.run.bind(phone.sql);
      let count = 0;
      phone.sql.run = (...statement) => {
        count += 1;
        if (count === stopAt) phone.sql.isOff = true;
        run(...statement);
      };
      isThrough = await phone.loop.now().then(
        () => true,
        () => false,
      );
      phone.restart();
      expect(phone.waiting).toBe(isThrough ? 0 : 2);
      await phone.loop.now();
      expect(await countOn(walk)).toBe(1);
      expect(phone.file.saved()).toEqual(phone.shown);
      await phone.loop.now();
      phone.do("habit.remove", {}, walk);
      await phone.loop.now();
      wait(minute);
      if (isThrough) expect(stopAt).toBeGreaterThan(5);
    }
  });

  it("is about one person, and keeps only what was not sent when the login ends by itself", async () => {
    await addOnWeb("/todos", { title: "A secret plan" });
    await phone.loop.now();
    phone.internet = "off";
    phone.do("todo.add", { title: "Waits" });
    expect([phone.file.personId, phone.file.profile?.name, phone.file.countUnsent()]).toEqual([tisha.id, "tisha", 1]);
    phone.file.forgetAllButUnsent();
    phone.restart();
    expect([phone.file.personId, phone.file.profile, phone.file.countUnsent()]).toEqual([tisha.id, null, 1]);
    expect(phone.plans.getState().data).toBeNull();
    // It is not in the file any more, and not only out of sight.
    const texts = phone.sql.all<{ row: string }>("select row from saved");
    expect(texts).toEqual([]);
    phone.internet = "on";
    phone.file.saveProfile(tisha);
    await phone.loop.now();
    expect(await titles()).toEqual(["A secret plan", "Waits"]);
  });

  it("counts nothing again when it comes back from a backup", async () => {
    await phone.loop.now();
    phone.internet = "off";
    const walk = phone.do("habit.add", { name: "Walk", goal: 9 });
    phone.do("habit.tap", { day: today, add: 1 }, walk);
    phone.sql.all("pragma wal_checkpoint(truncate)");
    copyFileSync(join(folder, "file"), join(folder, "backup"));
    phone.internet = "on";
    await phone.loop.now();
    await web.send("post", `/habits/${walk}/days/${today}/taps`, { tapId: newId(), add: 1 });
    expect(await countOn(walk)).toBe(2);

    for (const later of [day, 64 * day]) {
      wait(later);
      const copy = join(folder, `another phone ${later}`);
      copyFileSync(join(folder, "backup"), copy);
      const other = new RealPhone(await signedIn(app, auth, "tisha", openPhone(app)), copy, tisha);
      expect(other.waiting).toBe(2);
      await other.loop.now();
      expect([other.waiting, other.notSaved]).toEqual([0, []]);
      expect([...other.file.saved().habitDays.get(walk)!.values()]).toMatchObject([{ day: today, count: 2 }]);
      other.close();
    }
  });
});

describe("a problem of the phone itself", () => {
  const openAgain = () => new PhoneFile(phoneSql(join(folder, "file")));

  it("does not show a change that could not be written down", async () => {
    await phone.loop.now();
    phone.do("todo.add", { title: "Written" });
    phone.sql.isOff = true;
    expect(() => phone.do("todo.add", { title: "Lost" })).toThrow("This phone could not save it. Maybe its storage is full.");
    expect([...phone.shown.todos.values()].map(({ title }) => title)).toEqual(["Written"]);
    phone.sql.isOff = false;
    await phone.loop.now();
    expect(await titles()).toEqual(["Written"]);
  });

  it("saves the waiting list out of a broken file, and everything else comes back from the API", async () => {
    for (let count = 0; count < 100; count += 1) await addOnWeb("/todos", { title: `Old ${count}`, notes: "x".repeat(900) });
    await phone.loop.now();
    await addOnWeb("/habits", { name: "Later" });
    phone.internet = "off";
    const walk = phone.do("habit.add", { name: "Walk", goal: 5 });
    phone.do("habit.tap", { day: today, add: 1 }, walk);
    phone.close();
    // A part of the big table in the middle is not readable any more.
    const path = join(folder, "file");
    const bytes = readFileSync(path);
    bytes.fill(7, bytes.length - 60_000, bytes.length - 20_000);
    writeFileSync(path, bytes);

    let error: unknown;
    const sql = phoneSql(path);
    try {
      new PhoneFile(sql);
    } catch (one) {
      error = one;
    }
    expect(isBrokenFile(error)).toBe(true);
    const rescued = rescue(sql);
    sql.close();
    rmSync(path);
    const file = openAgain();
    file.takeOver(rescued);
    file.close();
    phone.start();
    expect([phone.file.personId, phone.waiting]).toEqual([tisha.id, 2]);
    phone.internet = "on";
    await phone.loop.now();
    expect(await countOn(walk)).toBe(1);
    expect(phone.shown.todos.size).toBe(100);
  });

  it("is not taken for a broken file when it is only full or busy", () => {
    for (const text of ["database or disk is full", "database is locked", "unable to open database file", "disk I/O error"]) {
      expect(isBrokenFile(new Error(`Error code 13: ${text}`))).toBe(false);
    }
    expect(isBrokenFile(new Error("Error code 26: file is not a database"))).toBe(true);
    // Nothing at all can be read of this one.
    writeFileSync(join(folder, "nonsense"), "This is a text, and not a database. ".repeat(200));
    const sql = phoneSql(join(folder, "nonsense"));
    expect(() => new PhoneFile(sql)).toThrow("not a database");
    expect(rescue(sql)).toEqual({ personId: null, profile: null, waiting: [], notSaved: [], messages: [], blocks: [] });
    sql.close();
  });

  it("knows the clock of the server, also after a restart", async () => {
    await phone.loop.now();
    expect(Math.abs(phone.file.clockDifference!)).toBeLessThan(1000);
    phone.restart();
    expect(phone.file.clockDifference).not.toBeNull();
  });
});

describe("the waiting list", () => {
  it("sends much more than the 120 changes of a minute, with the letters of any language", async () => {
    await phone.loop.now();
    phone.internet = "off";
    const habits = Array.from({ length: 3 }, (_, index) => phone.do("habit.add", { name: `Habit ${index}`, goal: 99 }));
    for (let count = 0; count < 210; count += 1) phone.do("habit.tap", { day: today, add: 1 }, habits[count % 3]);
    for (let count = 0; count < 200; count += 1) phone.do("todo.add", { title: `বাজার ${count}`, notes: "দুধ কিনতে হবে। ".repeat(66) });
    phone.internet = "on";
    await phone.loop.now();
    expect([phone.waiting, phone.notSaved]).toEqual([0, []]);
    for (const habit of habits) expect(await countOn(habit)).toBe(70);
    expect(await titles()).toHaveLength(200);
    for (const question of phone.asked) {
      expect(question.changes.length).toBeLessThanOrEqual(100);
      expect(Buffer.byteLength(JSON.stringify(question))).toBeLessThan(100_000);
    }
  });

  it("has room for the biggest to-do that the rules allow", async () => {
    await phone.loop.now();
    const steps = Array.from({ length: 20 }, () => ({ id: newId(), title: "ক".repeat(100) }));
    for (let count = 0; count < 12; count += 1) phone.do("todo.add", { title: "ক".repeat(200), notes: '"'.repeat(500) + "ক".repeat(500), steps });
    await phone.loop.now();
    expect([phone.waiting, phone.notSaved]).toEqual([0, []]);
  });

  it("is sent once, also when several things ask for it at the same moment", async () => {
    await phone.loop.now();
    const walk = phone.do("habit.add", { name: "Walk", goal: 9 });
    phone.do("habit.tap", { day: today, add: 1 }, walk);
    phone.loop.quietly();
    phone.loop.quietly();
    phone.loop.soon();
    await Promise.all([phone.loop.now(), phone.loop.now()]);
    expect(await countOn(walk)).toBe(1);
    expect(phone.asked.filter(({ changes }) => changes.length > 0)).toHaveLength(1);
  });

  it("takes along what somebody does while it is being sent", async () => {
    await phone.loop.now();
    phone.do("todo.add", { title: "First" });
    let second = "";
    phone.meanwhile = () => void (second = phone.do("todo.add", { title: "Second" }));
    await phone.loop.now();
    expect(phone.waiting).toBe(0);
    expect(phone.file.saved().todos.has(second)).toBe(true);
    expect(await titles()).toEqual(["First", "Second"]);
  });

  it("does nothing with an answer that comes after the log-out", async () => {
    await phone.loop.now();
    const howFar = phone.plans.howFar;
    phone.do("todo.add", { title: "Late" });
    phone.meanwhile = () => phone.loop.stop();
    await phone.loop.now();
    expect([phone.plans.howFar, phone.waiting]).toEqual([howFar, 1]);
  });

  it("says when the login is over, and keeps everything", async () => {
    await phone.loop.now();
    await web.send("post", "/auth/sign-out-everywhere");
    await phone.device.send("post", "/auth/sign-out");
    phone.do("todo.add", { title: "Waits" });
    await expect(phone.loop.now()).rejects.toMatchObject({ code: "not_signed_in" });
    expect([phone.isLoginOver, phone.waiting]).toEqual([true, 1]);
  });

  it("is right over midnight and over the end of a month", async () => {
    await web.send("put", "/money/budgets/2027-01", { amount: 5000, currency: "BDT" });
    const read = await addOnWeb("/habits", { name: "Read" });
    const rent = await addOnWeb("/todos", { title: "Rent", dueDay: today, repeat: { every: "month", until: null } });
    await phone.loop.now();
    phone.internet = "off";
    const spend = (amount: number, on: string) => phone.do("entry.add", { kind: "spending", amount, currency: "BDT", day: on });
    phone.do("habit.tick", { day: today, isDone: true }, read);
    phone.do("todo.done", { isDone: true }, rent);
    spend(300, today);
    // Now it is 1 February in Dhaka, and still without internet.
    wait(8 * 60 * minute);
    phone.restart();
    const tomorrow = addDays(today, 1);
    phone.do("habit.tick", { day: tomorrow, isDone: true }, read);
    spend(40, tomorrow);
    expect(homeAnswer(phone.shown, viewer()).money).toMatchObject({ month: "2027-02", spent: 40, budget: 5000 });
    expect(moneyAnswer(phone.shown, viewer(), "2027-01")).toMatchObject({ spent: 300 });
    expect(habitAnswer(phone.shown, viewer(), read)).toMatchObject({ habits: [{ longestStreak: 2 }] });
    const [home, todos] = [homeAnswer(phone.shown, viewer()), todosAnswer(phone.shown, viewer())];

    phone.internet = "on";
    await phone.loop.now();
    expect(phone.notSaved).toEqual([]);
    expect(await body<Home>("/home")).toEqual(home);
    expect(await body("/todos")).toEqual(todos);
    expect(todos.todos.find(({ id }) => id === nextIdOf(rent))).toMatchObject({ dueDay: "2027-02-28" });
  });
});

describe("a change that the API does not want", () => {
  /** There is room for 20 habits, and the website has filled it in the meantime. */
  async function fillHabits() {
    const ids = [];
    for (let count = 0; count < 20; count += 1) ids.push(await addOnWeb("/habits", { name: `Habit ${count}` }));
    return ids;
  }

  it("takes its later changes along, and lets all others through", async () => {
    await phone.loop.now();
    await fillHabits();
    const walk = phone.do("habit.add", { name: "Walk" });
    phone.do("habit.tick", { day: today, isDone: true }, walk);
    phone.do("todo.add", { title: "Goes on" });
    phone.do("habit.change", { name: "Long walk" }, walk);
    await phone.loop.now();
    expect(await titles()).toEqual(["Goes on"]);
    expect(phone.waiting).toBe(0);
    expect(phone.notSaved).toMatchObject([{ message: expect.stringContaining("There is room for 20 habits") as unknown, changes: [{ kind: "habit.add" }, { kind: "habit.tick" }, { kind: "habit.change" }] }]);
    expect(phone.shown.habits.has(walk)).toBe(false);
    // Not by itself, and also not after a restart.
    phone.restart();
    const asked = phone.asked.length;
    await phone.loop.now();
    expect(phone.asked.slice(asked).flatMap(({ changes }) => changes)).toEqual([]);
    expect(phone.file.countUnsent()).toBe(3);
  });

  it("can be tried again, in the right order", async () => {
    await phone.loop.now();
    const [first] = await fillHabits();
    const walk = phone.do("habit.add", { name: "Walk" });
    phone.do("habit.tick", { day: today, isDone: true }, walk);
    await phone.loop.now();
    const [group] = phone.notSaved;
    // Without room it comes back, with the same reason.
    phone.plans.tryAgain(group!);
    expect([phone.notSaved, phone.waiting]).toEqual([[], 2]);
    await phone.loop.now();
    expect(phone.notSaved).toEqual([group]);

    await web.send("delete", `/habits/${first}`);
    wait(2 * day);
    phone.plans.tryAgain(phone.notSaved[0]!);
    phone.restart();
    await phone.loop.now();
    expect([phone.notSaved, phone.waiting]).toEqual([[], 0]);
    // It still counts for the day on which it was made.
    expect(await countOn(walk)).toBe(1);
  });

  it("can be deleted, with everything that belongs to it", async () => {
    await phone.loop.now();
    await fillHabits();
    phone.do("habit.tick", { day: today, isDone: true }, phone.do("habit.add", { name: "Walk" }));
    phone.do("category.add", { name: "Garden", kind: "todo" });
    await phone.loop.now();
    phone.plans.forget(phone.notSaved[0]!);
    phone.restart();
    expect(phone.notSaved).toEqual([]);
    expect(phone.file.countUnsent()).toBe(0);
  });

  it("keeps its steps and its to-do with it", async () => {
    await phone.loop.now();
    for (let count = 0; count < 300; count += 1) phone.do("entry.add", { kind: "spending", amount: 1, currency: "BDT", day: today });
    const stepId = newId();
    const todo = phone.do("todo.add", { title: "Too much", dueDay: today, repeat: { every: "day", until: null }, steps: [{ id: stepId, title: "One" }] });
    phone.do("todo.step", { stepId, isDone: true }, todo);
    phone.do("todo.done", { isDone: true }, todo);
    phone.do("todo.change", { title: "The next one" }, nextIdOf(todo));
    await phone.loop.now();
    expect(phone.notSaved).toMatchObject([{ code: "too_many_requests", message: expect.stringContaining("try again tomorrow") as unknown }]);
    expect(phone.notSaved[0]!.changes.map(({ kind }) => kind)).toEqual(["todo.add", "todo.step", "todo.done", "todo.change"]);
  });

  it("is not sent for ever when it is too old, and never gets another number", async () => {
    await phone.loop.now();
    phone.internet = "off";
    phone.do("todo.add", { title: "Old" });
    wait(61 * day);
    phone.do("todo.add", { title: "New" });
    // By now, the login has ended too.
    for (const device of [web, phone.device]) await signedIn(app, auth, "tisha", device);
    phone.internet = "on";
    await phone.loop.now();
    expect(await titles()).toEqual(["New"]);
    expect(phone.notSaved).toMatchObject([{ code: "too_old" }]);
    const { changes } = phone.notSaved[0]!;
    phone.plans.tryAgain(phone.notSaved[0]!);
    await phone.loop.now();
    expect(phone.notSaved[0]!.changes).toEqual(changes);
  });

  it("comes again when only the API had a problem, but not for ever", async () => {
    vi.spyOn(Logger.prototype, "error").mockReturnValue();
    await phone.loop.now();
    phone.do("todo.add", { title: "First" });
    phone.do("todo.add", { title: "Second" });
    const change = vi.spyOn(database, "change");
    change.mockRejectedValueOnce(new Error("The connection is gone"));
    await expect(phone.loop.now()).rejects.toThrow("The server has a problem");
    expect(phone.waiting).toBe(2);
    for (let count = 0; count < 8; count += 1) {
      wait(minute);
      phone.restart();
      change.mockRejectedValueOnce(new Error("The connection is gone"));
      await expect(phone.loop.now()).rejects.toThrow();
    }
    expect([phone.waiting, phone.notSaved]).toEqual([2, []]);
    wait(minute);
    change.mockRejectedValueOnce(new Error("The connection is gone"));
    await expect(phone.loop.now()).rejects.toThrow();
    await phone.loop.now();
    expect(phone.notSaved).toMatchObject([{ changes: [{ input: { title: "First" } }] }]);
    expect(await titles()).toEqual(["Second"]);
  });
});
