import { describe, expect, test } from "vitest";
import {
  addDays, bestHabit, countHabitSchema, dayOfHabit, daysToTick, habitDetail, habitRuleText, longestStreakOf, newHabitSchema, nextReminders, shortDayText,
  streakOf, weekOfHabit, weekText, withTaps, type Habit, type HabitTap,
} from "../src/index.ts";
import { aHabit, aTodo } from "./fake-plans.ts";

/** A Thursday. */
const today = "2026-12-31";
/** Done on these days before today, where 0 is today. */
const doneOn = (...daysAgo: number[]) => daysAgo.map((ago) => ({ day: addDays(today, -ago) }));
const tapId = "11111111-1111-4111-8111-111111111111";
const lastSeven = [1, 2, 3, 4, 5, 6, 7];

describe("a streak", () => {
  test.each([
    ["nothing is done", [], 0, 0],
    ["only today is done", [0], 0, 1],
    ["yesterday is done and today is not over", [1, 2], 0, 2],
    ["today is done too", [0, 1, 2], 0, 3],
    ["yesterday was missed", [2, 3], 0, 0],
    ["today is done after a missed day", [0, 2, 3], 0, 1],
    ["all days here are done, and more before them", lastSeven, 5, 12],
    ["there are more before, but a day in between was missed", [1, 2, 4, 5, 6, 7], 5, 2],
  ])("when %s", (_, daysAgo, streakBefore, streak) => {
    const days = [...lastSeven, 0].map((ago) => ({ day: addDays(today, -ago), count: daysAgo.includes(ago) ? 1 : 0 }));
    expect(streakOf(aHabit({ days, streakBefore }), today)).toBe(streak);
  });

  test("goes on when midnight passes while the app is open", () => {
    const days = [0, ...lastSeven].map((ago) => ({ day: addDays(today, -ago) }));
    const habit = aHabit({ days, streakBefore: 4 });
    expect(streakOf(habit, today)).toBe(12);
    expect(streakOf(habit, addDays(today, 1))).toBe(12);
    expect(streakOf(habit, addDays(today, 2))).toBe(0);
  });

  test("does not count a day that has not begun yet, for somebody who has flown to the west", () => {
    const habit = aHabit({ days: doneOn(-1, 0, 1) });
    expect(streakOf(habit, today)).toBe(2);
    expect(streakOf(habit, addDays(today, 1))).toBe(3);
  });

  test("counts a day by the goal that it had, also after a new goal", () => {
    const days = [{ day: today, count: 5, goal: 10 }, { day: addDays(today, -1), count: 8, goal: 8 }, { day: addDays(today, -2), count: 7, goal: 8 }];
    expect(streakOf(aHabit({ goal: 10, days }), today)).toBe(1);
  });

  test("starts from 0 after the habit was stopped, and the longest one stays", () => {
    const old = doneOn(1, 2, 3).map((one) => ({ ...one, isEarlier: true }));
    const habit = aHabit({ days: old, longestStreak: 9 });
    expect([streakOf(habit, today), longestStreakOf(habit, today)]).toEqual([0, 9]);
    const again = aHabit({ days: [...old, ...doneOn(0)], longestStreak: 9 });
    expect([streakOf(again, today), longestStreakOf(again, today)]).toEqual([1, 9]);
    expect(longestStreakOf(aHabit({ days: doneOn(0, 1, 2), longestStreak: 2 }), today)).toBe(3);
  });
});

describe("taps that are on their way", () => {
  const water = aHabit({ name: "Drink 8 glasses", goal: 8, unit: "glasses", days: [{ day: today, count: 2 }] });
  const show = (habit: Habit, ...taps: HabitTap[]) => withTaps([aHabit(), habit], taps.map((change) => ({ id: habit.id, change })))[1]!;
  const add = (one: 1 | -1, day = today): HabitTap => ({ day, tapId, add: one });

  test("five fast ones are five more, and nothing goes below 0", () => {
    expect(dayOfHabit(show(water, add(1), add(1), add(1), add(1), add(1)), today).count).toBe(7);
    expect(dayOfHabit(show(water, add(-1), add(-1), add(-1), add(1)), today).count).toBe(1);
    expect(dayOfHabit(show(water, add(1, addDays(today, -3))), addDays(today, -3))).toMatchObject({ count: 1, goal: 8 });
  });

  test("ticking off reaches the goal and keeps a higher number, and taking it back empties the day", () => {
    expect(dayOfHabit(show(water, { day: today, isDone: true }), today).count).toBe(8);
    expect(dayOfHabit(show(water, { day: today, isDone: true }, add(1), { day: today, isDone: true }), today).count).toBe(9);
    expect(dayOfHabit(show(water, { day: today, isDone: true }, { day: today, isDone: false }), today).count).toBe(0);
  });

  test("move the streak at once", () => {
    const habit = aHabit({ days: doneOn(1, 2) });
    expect(streakOf(show(habit, { day: today, isDone: true }), today)).toBe(3);
    expect(streakOf(show(habit, { day: addDays(today, -1), isDone: false }), today)).toBe(0);
  });
});

test("Home shows the habit with the longest streak right now", () => {
  const [short, long, stopped, tie] = [
    aHabit({ name: "short", days: doneOn(1) }), aHabit({ name: "long", days: doneOn(0, 1) }),
    aHabit({ name: "stopped", days: doneOn(0, 1, 2), stoppedAt: "2026-12-31T10:00:00.000Z" }),
    aHabit({ name: "newer", days: doneOn(0, 1), createdAt: "2026-12-20T00:00:00.000Z" }),
  ];
  expect(bestHabit([tie, short, stopped, long], today)?.name).toBe("long");
  expect(bestHabit([stopped], today)).toBeNull();
});

test("the week goes from Monday to Sunday, and what comes later is open", () => {
  const week = weekOfHabit(aHabit({ days: doneOn(0, 3, 4) }), today);
  expect(week.map(({ day, isDone }) => [day.slice(-2), isDone])).toEqual([
    ["28", true], ["29", false], ["30", false], ["31", true], ["01", false], ["02", false], ["03", false],
  ]);
  expect(week.findIndex(({ isToday }) => isToday)).toBe(3);
  expect(weekText(week)).toBe("This week: Monday, Thursday done");
  expect(weekText(weekOfHabit(aHabit(), today))).toBe("This week: no day done yet");
});

test("the texts say how a habit goes", () => {
  expect(habitDetail(aHabit(), today)).toBe("No streak yet");
  expect(habitDetail(aHabit({ days: doneOn(0) }), today)).toBe("1 day in a row");
  const water = { goal: 8, unit: "glasses" };
  expect(habitDetail(aHabit(water), today)).toBe("0 of 8 glasses today");
  expect(habitDetail(aHabit({ ...water, days: [{ day: today, count: 6 }, ...doneOn(1, 2)] }), today)).toBe("6 of 8 glasses today, 2 days in a row");
  expect(habitRuleText(aHabit({ reminderTime: "20:00" }))).toBe("Every day, reminder at 8:00 pm");
  expect([habitRuleText(aHabit(water)), habitRuleText(aHabit({ goal: 3 }))]).toEqual(["8 glasses a day", "3 a day"]);
  expect(daysToTick(today).map((day) => shortDayText(day, today))).toEqual([
    "Today", "Yesterday", "Tuesday", "Monday", "Sunday", "Saturday", "Friday", "Last Thursday",
  ]);
});

test("a new habit needs only a name, and bad values are explained", () => {
  expect(newHabitSchema.parse({ name: " Read " })).toEqual({ name: "Read", goal: 1, unit: "", reminderTime: null });
  const messages = (input: object) => newHabitSchema.safeParse({ name: "x", ...input }).error?.issues.map(({ message }) => message);
  for (const goal of [0, 1.5, 1000, NaN]) expect(messages({ goal })).toEqual(["Please use a whole number from 1 to 999."]);
  expect(messages({ name: "" })).toEqual(["Please write a name."]);
  expect(messages({ reminderTime: "25:00" })).toEqual(["Please choose a time, like 5:30 pm."]);
  for (const add of [0, 2, -5]) expect(countHabitSchema.safeParse({ tapId, add }).success).toBe(false);
});

describe("the reminders of habits", () => {
  const timeZone = "Asia/Dhaka";
  /** 6 pm in Dhaka. */
  const now = new Date("2026-12-31T12:00:00Z");
  const remind = (habits: Habit[], todos = [] as Parameters<typeof nextReminders>[0]["todos"], at = now) =>
    nextReminders({ todos, habits }, { timeZone, now: at });

  test("come once a day, but not on a day that is done and not for a stopped habit", () => {
    const read = { name: "Read", reminderTime: "20:00" };
    const first = (habit: Habit) => remind([habit]).slice(0, 1).map(({ kind, title, body, at }) => [kind, title, body, at.toISOString()]);
    expect(first(aHabit(read))).toEqual([["habit", "Read", "Every day at 8:00 pm", "2026-12-31T14:00:00.000Z"]]);
    expect(first(aHabit({ ...read, days: doneOn(0) }))).toEqual([["habit", "Read", "Every day at 8:00 pm", "2027-01-01T14:00:00.000Z"]]);
    expect(first(aHabit({ ...read, reminderTime: "09:00", goal: 8, unit: "glasses" }))).toEqual([["habit", "Read", "8 glasses today", "2027-01-01T03:00:00.000Z"]]);
    expect(remind([aHabit({ ...read, stoppedAt: now.toISOString() }), aHabit()])).toEqual([]);
    expect(remind([aHabit(read)])).toHaveLength(31);
  });

  test("share the 50 places with the to-dos, and the earliest ones win", () => {
    const habits = Array.from({ length: 20 }, (_, place) => aHabit({ name: `Habit ${place}`, reminderTime: "20:00" }));
    const todos = Array.from({ length: 40 }, (_, place) =>
      aTodo({ title: `To-do ${place}`, dueDay: addDays(today, place), dueTime: "19:00", reminderMinutes: 0 }));
    const planned = remind(habits, todos);
    expect(planned).toHaveLength(50);
    expect(planned.map(({ at }) => at.getTime())).toEqual(planned.map(({ at }) => at.getTime()).sort((a, b) => a - b));
    // Each evening has one to-do at 7 pm and then 20 habits at 8 pm. So 50 places reach into the third evening.
    expect(planned.filter(({ kind }) => kind === "todo").map(({ title }) => title)).toEqual(["To-do 0", "To-do 1", "To-do 2"]);
    // Nothing that is left out comes sooner than what is planned.
    const last = planned.at(-1)!.at;
    const everything = [...habits.flatMap((habit) => remind([habit])), ...todos.flatMap((todo) => remind([], [todo]))];
    expect(everything.filter(({ at }) => at < last).every(({ key }) => planned.some((one) => one.key === key))).toBe(true);

    // After a day, the free places are filled again.
    const nextDay = remind(habits, todos, new Date(now.getTime() + 24 * 60 * 60_000));
    expect(nextDay).toHaveLength(50);
    expect(nextDay.some(({ title }) => title === "To-do 3")).toBe(true);
  });

  test("a to-do wins at the same minute", () => {
    const habits = Array.from({ length: 60 }, () => aHabit({ reminderTime: "20:00" }));
    expect(remind(habits, [aTodo({ title: "Call", dueDay: today, dueTime: "20:00", reminderMinutes: 0 })])[0]?.title).toBe("Call");
  });
});
