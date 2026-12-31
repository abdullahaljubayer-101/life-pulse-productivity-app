import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import type { Database } from "../../../src/ports/database.ts";
import type { User } from "../../../src/ports/user-repository.ts";
import { aHabitDay, aStoredHabit, daysFrom } from "../../helpers/habits.ts";
import { aPerson, minutesLater, noon } from "../../helpers/people.ts";

const today = "2027-01-10";
const since = "2027-01-03";

export function describeHabits(database: () => Database) {
  const repositories = () => database().repositories;
  const addPerson = async (): Promise<User> => {
    const user = aPerson();
    await repositories().users.create(user);
    return user;
  };

  describe("habits", () => {
    it("come back with everything, and only the days of the last week", async () => {
      const tisha = await addPerson();
      const { habits } = repositories();
      const tapIds = [randomUUID(), randomUUID()];
      const days = [aHabitDay("2027-01-02"), aHabitDay(since, { count: 3, goal: 8, round: 2, tapIds }), aHabitDay(today, { count: 0 })];
      const water = aStoredHabit(tisha, {
        name: "Drink water", goal: 8, unit: "glasses", reminderTime: "00:05", round: 3, stoppedAt: noon, isSample: true, changedAt: minutesLater(1), days,
      });
      await habits.add([water, aStoredHabit(tisha, { createdAt: minutesLater(1) })]);
      const found = await habits.find(tisha.id, water.id, since);
      expect(found).toEqual({ ...water, days: days.slice(1), streakBefore: 0, longestStreak: 1 });
      expect((await habits.list(tisha.id, since)).map(({ name }) => name)).toEqual(["Drink water", "Read"]);
      expect((await habits.list(tisha.id, since))[0]).toEqual(found);
      expect(await habits.count(tisha.id)).toBe(2);
    });

    it("know their streaks, also from long ago", async () => {
      const tisha = await addPerson();
      const { habits } = repositories();
      const streaks = async (days: ReturnType<typeof daysFrom>, round = 1) => {
        const habit = aStoredHabit(tisha, { days, round });
        await habits.add([habit]);
        const { streakBefore, longestStreak } = (await habits.find(tisha.id, habit.id, since))!;
        return [streakBefore, longestStreak];
      };
      expect(await streaks([])).toEqual([0, 0]);
      expect(await streaks(daysFrom("2027-01-04", today))).toEqual([0, 7]);
      expect(await streaks(daysFrom("2026-12-30", today))).toEqual([4, 12]);
      expect(await streaks(daysFrom("2026-12-30", "2027-01-02"))).toEqual([4, 4]);
      expect(await streaks(daysFrom("2026-12-30", "2027-01-01"))).toEqual([0, 3]);
      // Over a year and the 29th of February, with a gap after it.
      expect(await streaks([...daysFrom("2023-12-31", "2024-12-31"), ...daysFrom("2027-01-01", today)])).toEqual([2, 367]);
      // A day that did not reach its goal breaks the row, and a goal of its own counts for each day.
      expect(await streaks([...daysFrom("2026-12-28", "2026-12-31"), aHabitDay("2027-01-01", { count: 2, goal: 3 }), aHabitDay("2027-01-02")])).toEqual([1, 4]);
      expect(await streaks([...daysFrom("2026-12-28", "2026-12-31", { count: 9, goal: 8 }), ...daysFrom("2027-01-01", "2027-01-02")])).toEqual([6, 6]);
      // The days before a stop do not join the ones after it.
      expect(await streaks([...daysFrom("2026-12-20", "2026-12-31"), ...daysFrom("2027-01-01", today, { round: 2 })], 2)).toEqual([2, 12]);
      expect(await streaks(daysFrom("2026-12-20", today), 2)).toEqual([0, 22]);
    });

    it("belong to one person", async () => {
      const [tisha, rafi] = [await addPerson(), await addPerson()];
      const { habits } = repositories();
      const read = aStoredHabit(tisha, { days: [aHabitDay(today)] });
      await habits.add([read]);
      expect(await habits.find(rafi.id, read.id, since)).toBeNull();
      expect(await database().transaction((own) => own.habits.findToChange(rafi.id, read.id, since))).toBeNull();
      expect(await habits.change(rafi.id, read.id, { name: "Mine" })).toBe(false);
      await habits.saveDays(rafi.id, read.id, [aHabitDay(today, { count: 0 })]);
      expect(await habits.remove(rafi.id, read.id)).toBe(false);
      expect([await habits.list(rafi.id, since), await habits.listOfDays(rafi.id, since, today), await habits.search(rafi.id, "read", since, 9)]).toEqual([[], [], []]);
      expect(await habits.count(rafi.id)).toBe(0);
      expect(await habits.find(tisha.id, read.id, since)).toMatchObject(read);
    });

    it("change, and save the days that are given", async () => {
      const tisha = await addPerson();
      const { habits } = repositories();
      const read = aStoredHabit(tisha, { reminderTime: "20:00", days: daysFrom("2027-01-08", today) });
      await habits.add([read]);
      const change = { name: "Read more", goal: 2, unit: "books", round: 2, stoppedAt: noon, changedAt: noon };
      expect(await habits.change(tisha.id, read.id, change)).toBe(true);
      expect(await habits.change(tisha.id, read.id, {})).toBe(true);
      const tapIds = [randomUUID()];
      await habits.saveDays(tisha.id, read.id, [aHabitDay("2027-01-07"), aHabitDay(today, { count: 5, goal: 2, round: 2, tapIds })]);
      await habits.saveDays(tisha.id, read.id, []);
      const days = [...daysFrom("2027-01-07", "2027-01-09"), aHabitDay(today, { count: 5, goal: 2, round: 2, tapIds })];
      expect(await habits.find(tisha.id, read.id, since)).toEqual({ ...read, ...change, days, streakBefore: 0, longestStreak: 3 });
      await habits.change(tisha.id, read.id, { reminderTime: null, stoppedAt: null });
      expect(await habits.find(tisha.id, read.id, since)).toMatchObject({ name: "Read more", reminderTime: null, stoppedAt: null });

      expect(await habits.remove(tisha.id, read.id)).toBe(true);
      expect(await habits.remove(tisha.id, read.id)).toBe(false);
      expect(await habits.listOfDays(tisha.id, since, today)).toEqual([]);
    });

    it("count every change when many arrive together", async () => {
      const tisha = await addPerson();
      const { habits } = repositories();
      const water = aStoredHabit(tisha, { goal: 8 });
      await habits.add([water]);
      const addOne = () =>
        database().transaction(async (own) => {
          const { days } = (await own.habits.findToChange(tisha.id, water.id, since))!;
          await own.habits.saveDays(tisha.id, water.id, [aHabitDay(today, { count: (days[0]?.count ?? 0) + 1, goal: 8 })]);
        });
      await Promise.all(Array.from({ length: 8 }, addOne));
      expect((await habits.find(tisha.id, water.id, since))?.days).toEqual([aHabitDay(today, { count: 8, goal: 8 })]);
    });

    it("are found by their days and by their name", async () => {
      const tisha = await addPerson();
      const { habits } = repositories();
      const read = aStoredHabit(tisha, { days: [aHabitDay("2026-12-31"), aHabitDay("2027-01-01", { count: 0 }), aHabitDay("2027-01-31", { count: 2, goal: 3 })] });
      const later = aStoredHabit(tisha, { name: "Read 100% of it", createdAt: minutesLater(1) });
      const stopped = aStoredHabit(tisha, { name: "READ news", stoppedAt: noon, createdAt: minutesLater(2) });
      await habits.add([read, later, stopped]);
      expect(await habits.listOfDays(tisha.id, "2027-01-01", "2027-01-31")).toEqual([
        { id: read.id, name: "Read", days: [{ day: "2027-01-31", count: 2, goal: 3 }] },
        { id: later.id, name: later.name, days: [] },
        { id: stopped.id, name: stopped.name, days: [] },
      ]);
      const names = async (text: string, limit = 20) => (await habits.search(tisha.id, text, since, limit)).map(({ name }) => name);
      expect(await names("read")).toEqual([later.name, "Read", stopped.name]);
      expect(await names("read", 1)).toEqual([later.name]);
      expect(await names("0%")).toEqual([later.name]);
      expect(await names("%_")).toEqual([]);
    });

    it("know which ones are samples, and go with their person", async () => {
      const [tisha, rafi] = [await addPerson(), await addPerson()];
      const { habits, users } = repositories();
      const days = [aHabitDay(today)];
      const own = aStoredHabit(tisha, { days });
      await habits.add([own, aStoredHabit(tisha, { isSample: true, days }), aStoredHabit(tisha, { isSample: true, changedAt: noon })]);
      await habits.add([aStoredHabit(rafi, { isSample: true, days })]);
      expect(await habits.countSamples(tisha.id)).toEqual({ all: 2, changed: 1 });
      await habits.removeSamples(tisha.id);
      expect((await habits.list(tisha.id, since)).map(({ id }) => id)).toEqual([own.id]);
      expect(await habits.countSamples(rafi.id)).toEqual({ all: 1, changed: 0 });

      await users.remove(tisha.id);
      expect(await habits.list(tisha.id, since)).toEqual([]);
      expect(await habits.count(rafi.id)).toBe(1);
    });
  });
}
