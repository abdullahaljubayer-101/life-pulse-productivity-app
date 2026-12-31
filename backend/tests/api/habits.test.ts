import { randomUUID } from "node:crypto";
import type { Server } from "node:http";
import type { INestApplication } from "@nestjs/common";
import { addDays, habitSchema, habitsSchema, longestStreakOf, streakOf, type Habit } from "@life-pulse/shared";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MemoryAuthProvider } from "../../src/adapters/memory/auth-provider.ts";
import { createMemoryDatabase } from "../../src/adapters/memory/database.ts";
import type { Database } from "../../src/ports/database.ts";
import { openPhone, refusalOf, type Device } from "../helpers/devices.ts";
import { aStoredHabit, daysFrom } from "../helpers/habits.ts";
import { signedIn } from "../helpers/signed-in.ts";
import { startApp } from "../helpers/start-app.ts";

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

const add = async (device: Device, input: object = {}): Promise<Habit> => {
  const answer = await device.send("post", "/habits", { name: "Read", ...input });
  expect(answer.body).not.toHaveProperty("error");
  return habitSchema.parse(answer.body);
};
const list = async (device: Device) => habitsSchema.parse((await device.send("get", "/habits")).body).habits;
const show = async (device: Device, id: string) => habitSchema.parse((await device.send("get", `/habits/${id}`)).body);
const change = async (device: Device, id: string, input: object) => habitSchema.parse((await device.send("patch", `/habits/${id}`, input)).body);
const tick = async (device: Device, id: string, day = today, isDone = true) =>
  habitSchema.parse((await device.send("put", `/habits/${id}/days/${day}`, { isDone })).body);
const count = async (device: Device, id: string, add: 1 | -1 = 1, tapId: string = randomUUID(), day = today) =>
  habitSchema.parse((await device.send("post", `/habits/${id}/days/${day}/taps`, { tapId, add })).body);
const countOn = ({ days }: Habit, day = today) => days.find((one) => one.day === day)?.count;
/** The streak right now and the longest one. */
const streaks = (habit: Habit, day = today) => [streakOf(habit, day), longestStreakOf(habit, day)];

/** A habit that has been there for a while. */
async function addOlder(change: Parameters<typeof aStoredHabit>[1]) {
  const owner = (await database.repositories.users.findBySubject((await auth.findLogin("tisha@example.com"))!.subject))!;
  const habit = aStoredHabit(owner, change);
  await database.repositories.habits.add([habit]);
  return habit.id;
}

describe("a habit", () => {
  it("needs only a name, and has everything else when it is wanted", async () => {
    const read = await add(tisha);
    expect(read).toMatchObject({ name: "Read", goal: 1, unit: "", reminderTime: null, stoppedAt: null, isSample: false, streakBefore: 0, longestStreak: 0 });
    expect(read.days).toEqual(Array.from({ length: 8 }, (_, index) => ({ day: addDays("2027-01-24", index), count: 0, goal: 1, isEarlier: false })));

    vi.setSystemTime(new Date(now.getTime() + 1000));
    const fields = { name: "Drink water", goal: 8, unit: "glasses", reminderTime: "20:00" };
    const water = await add(tisha, fields);
    expect(water).toMatchObject(fields);
    expect(await show(tisha, water.id)).toEqual(water);
    expect((await list(tisha)).map(({ name }) => name)).toEqual(["Read", "Drink water"]);
  });

  it("explains what is wrong", async () => {
    const { code, fields } = refusalOf(await tisha.send("post", "/habits", { name: " ", goal: 0, unit: "x".repeat(21), reminderTime: "24:00" }));
    expect(code).toBe("invalid_input");
    expect(Object.keys(fields).sort()).toEqual(["goal", "name", "reminderTime", "unit"]);
    for (const goal of [1.5, 1000, "3"]) expect(refusalOf(await tisha.send("post", "/habits", { name: "x", goal })).fields).toHaveProperty("goal");
    expect(refusalOf(await tisha.send("post", "/habits", { name: "a\u0000b" })).code).toBe("invalid_input");
  });

  it("changes only the parts that are sent", async () => {
    const { id } = await add(tisha, { goal: 8, unit: "glasses", reminderTime: "20:00" });
    expect(await change(tisha, id, { name: "Water" })).toMatchObject({ name: "Water", goal: 8, unit: "glasses", reminderTime: "20:00" });
    expect(await change(tisha, id, { reminderTime: null, unit: "" })).toMatchObject({ name: "Water", unit: "", reminderTime: null });
    expect(refusalOf(await tisha.send("patch", `/habits/${id}`, { goal: null })).fields).toHaveProperty("goal");
  });

  it("goes with all its days", async () => {
    const { id } = await add(tisha);
    await tick(tisha, id);
    expect((await tisha.send("delete", `/habits/${id}`)).status).toBe(204);
    expect((await tisha.send("delete", `/habits/${id}`)).status).toBe(404);
    expect(await list(tisha)).toEqual([]);
  });

  it("belongs to one person, and nobody else learns that it exists", async () => {
    const rafi = await signedIn(app, auth, "rafi", openPhone(app));
    const { id } = await add(tisha);
    const tries = async (one: string) => {
      const answers = [
        await rafi.send("get", `/habits/${one}`),
        await rafi.send("patch", `/habits/${one}`, { name: "Mine" }),
        await rafi.send("patch", `/habits/${one}`, { isStopped: true }),
        await rafi.send("put", `/habits/${one}/days/${today}`, { isDone: true }),
        await rafi.send("post", `/habits/${one}/days/${today}/taps`, { tapId: nobodysId, add: 1 }),
        await rafi.send("delete", `/habits/${one}`),
      ];
      return answers.map((answer) => [answer.status, refusalOf(answer).message]);
    };
    const [real, invented] = [await tries(id), await tries(nobodysId)];
    expect(real).toEqual(Array.from({ length: 6 }, () => [404, "This habit is not here any more."]));
    expect(real).toEqual(invented);
    expect((await list(rafi)).every(({ isSample }) => isSample)).toBe(true);
    expect(await show(tisha, id)).toMatchObject({ name: "Read", stoppedAt: null });
    expect(countOn(await show(tisha, id))).toBe(0);
  });

  it("needs somebody who is signed in", async () => {
    const stranger = openPhone(app);
    expect((await stranger.send("get", "/habits")).status).toBe(401);
    expect((await stranger.send("post", "/habits", { name: "x" })).status).toBe(401);
  });

  it("has room for 20, and the stopped ones count too", async () => {
    const habits = [];
    for (let index = 0; index < 20; index += 1) habits.push(await add(tisha));
    await change(tisha, habits[0]!.id, { isStopped: true });
    expect(refusalOf(await tisha.send("post", "/habits", { name: "One more" }))).toMatchObject({
      code: "not_allowed", message: "There is room for 20 habits, with the stopped ones. Please delete some first.",
    });
  });
});

describe("ticking a day", () => {
  it("sets it and does not switch it, so the same request twice does no harm", async () => {
    const { id } = await add(tisha);
    await tick(tisha, id);
    expect(countOn(await tick(tisha, id))).toBe(1);
    expect(countOn(await tick(tisha, id, today, false))).toBe(0);
    expect(countOn(await tick(tisha, id, today, false))).toBe(0);
  });

  it("works for today and the seven days before, in the time zone of the person", async () => {
    const { id } = await add(tisha);
    expect(countOn(await tick(tisha, id, "2027-01-24"), "2027-01-24")).toBe(1);
    for (const day of ["2027-01-23", "2027-02-01"]) {
      const { fields } = refusalOf(await tisha.send("put", `/habits/${id}/days/${day}`, { isDone: true }));
      expect(fields).toEqual({ day: "You can change today and the 7 days before." });
    }
    for (const day of ["2027-02-30", "today", "2027-01-31T00:00"]) {
      expect((await tisha.send("put", `/habits/${id}/days/${day}`, { isDone: true })).status).toBe(404);
    }

    // It is still the 31st in Dhaka for one second, and then the 1st. In New York it stays the 31st.
    vi.setSystemTime(new Date("2027-01-31T17:59:59Z"));
    expect((await tisha.send("put", `/habits/${id}/days/2027-02-01`, { isDone: true })).status).toBe(400);
    vi.setSystemTime(new Date("2027-01-31T18:00:00Z"));
    expect((await tisha.send("put", `/habits/${id}/days/2027-02-01`, { isDone: true })).status).toBe(200);
    await tisha.send("patch", "/me", { timeZone: "America/New_York" });
    expect((await show(tisha, id)).days.map(({ day }) => day)).toEqual(Array.from({ length: 8 }, (_, index) => addDays("2027-01-24", index)));
    expect((await tisha.send("put", `/habits/${id}/days/2027-02-01`, { isDone: true })).status).toBe(400);
  });

  it("goes on in the night when the clocks change", async () => {
    vi.setSystemTime(new Date("2027-03-26T12:00:00Z"));
    tisha = await signedIn(app, auth, "tisha");
    await tisha.send("patch", "/me", { timeZone: "Europe/Berlin" });
    const { id } = await add(tisha);
    // Summer time begins in the night to Sunday, 28 March. This day has 23 hours.
    for (const [time, day] of [["2027-03-26T22:59:00Z", "2027-03-26"], ["2027-03-26T23:01:00Z", "2027-03-27"], ["2027-03-28T21:59:00Z", "2027-03-28"], ["2027-03-28T22:01:00Z", "2027-03-29"]] as const) {
      vi.setSystemTime(new Date(time));
      await tick(tisha, id, day);
      expect((await show(tisha, id)).days.at(-1)).toMatchObject({ day, count: 1 });
    }
    expect(streaks(await show(tisha, id), "2027-03-29")).toEqual([4, 4]);
  });

  it("does not use up the new things of a day", async () => {
    const { id } = await add(tisha);
    for (let index = 0; index < 340; index += 1) {
      if (index % 100 === 0) vi.setSystemTime(new Date(now.getTime() + index * 700));
      expect((await tisha.send("put", `/habits/${id}/days/${today}`, { isDone: index % 2 === 0 })).status).toBe(200);
    }
    await add(tisha);
  });
});

describe("counting", () => {
  it("adds every fast tap, and a request that arrives twice only once", async () => {
    const { id } = await add(tisha, { goal: 8, unit: "glasses" });
    await Promise.all(Array.from({ length: 5 }, () => count(tisha, id)));
    expect(countOn(await show(tisha, id))).toBe(5);

    const tapId = randomUUID();
    await Promise.all([count(tisha, id, 1, tapId), count(tisha, id, 1, tapId)]);
    expect(countOn(await count(tisha, id, 1, tapId))).toBe(6);
    // The answer to an older tap arrives again after newer ones.
    await count(tisha, id);
    expect(countOn(await count(tisha, id, 1, tapId))).toBe(7);
  });

  it("adds the taps of two devices together", async () => {
    const phone = await signedIn(app, auth, "tisha", openPhone(app));
    const { id } = await add(tisha, { goal: 8 });
    await Promise.all([count(tisha, id), count(phone, id), count(tisha, id), count(phone, id), count(phone, id, -1)]);
    expect([countOn(await show(tisha, id)), countOn(await show(phone, id))]).toEqual([3, 3]);
  });

  it("never goes below nothing, and keeps going above the goal", async () => {
    const { id } = await add(tisha, { goal: 2 });
    expect(countOn(await count(tisha, id, -1))).toBe(0);
    for (let index = 0; index < 3; index += 1) await count(tisha, id);
    const done = await show(tisha, id);
    expect([countOn(done), ...streaks(done)]).toEqual([3, 1, 1]);
    expect(refusalOf(await tisha.send("post", `/habits/${id}/days/${today}/taps`, { tapId: randomUUID(), add: 5 })).fields).toHaveProperty("add");
    expect(refusalOf(await tisha.send("post", `/habits/${id}/days/${today}/taps`, { add: 1 })).fields).toHaveProperty("tapId");
  });

  it("can be filled up or emptied with one tick", async () => {
    const { id } = await add(tisha, { goal: 8 });
    await count(tisha, id);
    expect(countOn(await tick(tisha, id))).toBe(8);
    await count(tisha, id);
    expect(countOn(await tick(tisha, id))).toBe(9);
    expect(countOn(await tick(tisha, id, today, false))).toBe(0);
  });
});

describe("a streak", () => {
  it("is not broken by today, and is by a day that is over", async () => {
    const id = await addOlder({ days: daysFrom("2027-01-20", "2027-01-30") });
    expect(streaks(await show(tisha, id))).toEqual([11, 11]);
    expect(streaks(await tick(tisha, id))).toEqual([12, 12]);
    expect(streaks(await tick(tisha, id, today, false))).toEqual([11, 11]);
    vi.setSystemTime(new Date("2027-01-31T18:00:00Z"));
    expect(streaks(await show(tisha, id), "2027-02-01")).toEqual([0, 11]);
    // Yesterday was forgotten. It can still be ticked off, and then the streak is whole again.
    expect(streaks(await tick(tisha, id, today), "2027-02-01")).toEqual([12, 12]);
  });

  it("joins or falls apart when an older day is corrected", async () => {
    const id = await addOlder({ days: [...daysFrom("2026-12-01", "2027-01-25"), ...daysFrom("2027-01-27", today)] });
    expect(streaks(await show(tisha, id))).toEqual([5, 56]);
    expect(streaks(await tick(tisha, id, "2027-01-26"))).toEqual([62, 62]);
    expect(streaks(await tick(tisha, id, "2027-01-24", false))).toEqual([7, 54]);
  });

  it("keeps the days of an older goal when the goal changes", async () => {
    const id = await addOlder({ goal: 2, days: daysFrom("2027-01-28", today, { count: 2, goal: 2 }) });
    const changed = await change(tisha, id, { goal: 5 });
    expect(changed.days.map(({ goal }) => goal)).toEqual([2, 2, 2, 2, 2, 2, 2, 5]);
    expect(streaks(changed)).toEqual([3, 3]);
    // A day before the change still needs only what it needed then.
    await count(tisha, id, 1, randomUUID(), "2027-01-27");
    expect(streaks(await count(tisha, id, 1, randomUUID(), "2027-01-27"))).toEqual([4, 4]);
    expect(streaks(await change(tisha, id, { goal: 1 }))).toEqual([5, 5]);
    // Another name is no new goal.
    expect((await change(tisha, id, { name: "x", goal: 1 })).days.map(({ goal }) => goal)).toEqual([2, 2, 2, 2, 2, 2, 2, 1]);
  });
});

describe("a stopped habit", () => {
  it("keeps its history, and cannot be ticked off", async () => {
    const id = await addOlder({ days: daysFrom("2027-01-20", today) });
    const stopped = await change(tisha, id, { isStopped: true });
    expect(stopped.stoppedAt).toBe(now.toISOString());
    expect(stopped.days.every(({ count }) => count === 1)).toBe(true);
    for (const answer of [
      await tisha.send("put", `/habits/${id}/days/${today}`, { isDone: false }),
      await tisha.send("post", `/habits/${id}/days/${today}/taps`, { tapId: randomUUID(), add: 1 }),
    ]) {
      expect(refusalOf(answer)).toMatchObject({ code: "not_allowed", message: "This habit is stopped. Please start it again first." });
    }
    vi.setSystemTime(new Date(now.getTime() + 60_000));
    expect((await change(tisha, id, { isStopped: true })).stoppedAt).toBe(now.toISOString());
  });

  it("starts again with a streak of zero. The history and the longest streak stay", async () => {
    const id = await addOlder({ days: daysFrom("2027-01-10", "2027-01-26") });
    await change(tisha, id, { isStopped: true });
    const again = await change(tisha, id, { isStopped: false });
    expect(again.stoppedAt).toBeNull();
    expect(streaks(again)).toEqual([0, 17]);
    expect(countOn(again, "2027-01-26")).toBe(1);

    expect(streaks(await tick(tisha, id))).toEqual([1, 17]);
    // A day from before the stop does not join the new streak to the old one.
    for (const day of ["2027-01-27", "2027-01-28", "2027-01-29"]) await tick(tisha, id, day);
    expect(streaks(await tick(tisha, id, "2027-01-30"))).toEqual([1, 21]);
    vi.setSystemTime(new Date("2027-02-01T12:00:00Z"));
    expect(streaks(await tick(tisha, id, "2027-02-01"), "2027-02-01")).toEqual([2, 21]);
  });

  it("can be done on the same day for the new streak, unless the day was done already", async () => {
    const [done, open] = [await addOlder({ days: daysFrom("2027-01-29", today) }), await addOlder({ goal: 3, days: daysFrom(today, today, { goal: 3 }) })];
    for (const id of [done, open]) {
      await change(tisha, id, { isStopped: true });
      await change(tisha, id, { isStopped: false });
    }
    expect(streaks(await show(tisha, done))).toEqual([0, 3]);
    expect(countOn(await show(tisha, open))).toBe(1);
    await count(tisha, open);
    expect(streaks(await count(tisha, open))).toEqual([1, 1]);
    vi.setSystemTime(new Date("2027-02-01T12:00:00Z"));
    expect(streaks(await tick(tisha, done, "2027-02-01"), "2027-02-01")).toEqual([1, 3]);
  });

  it("starts again only once, also when the request arrives twice", async () => {
    const id = await addOlder({ days: daysFrom("2027-01-29", today) });
    await change(tisha, id, { isStopped: false });
    expect(streaks(await show(tisha, id))).toEqual([3, 3]);
    await change(tisha, id, { isStopped: true });
    await change(tisha, id, { isStopped: false });
    vi.setSystemTime(new Date("2027-02-01T12:00:00Z"));
    await tick(tisha, id, "2027-02-01");
    expect(streaks(await change(tisha, id, { isStopped: false }), "2027-02-01")).toEqual([1, 3]);
  });
});
