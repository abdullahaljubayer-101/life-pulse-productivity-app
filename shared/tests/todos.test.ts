import { describe, expect, test } from "vitest";
import {
  calendarItems, calendarTime, changeTodoForm, dayIn, emptyTodoForm, missingSamples, newTodoSchema, nextReminders, nextText, planTexts,
  projectOrder, reminderMoment, reminderOptions, todayTodos, todoDetail, todoFormOf, todoInputOf, todoListsOf, withTicks, type Project, type Todo, type TodoForm,
} from "../src/index.ts";
import { anEntry } from "./fake-plans.ts";

const dhaka = "Asia/Dhaka";
/** Thursday, 31 December 2026, 6 pm in Dhaka. */
const now = new Date("2026-12-31T12:00:00Z");
const today = dayIn(dhaka, now);

let count = 0;
const todo = (fields: Partial<Todo>): Todo => ({
  id: `00000000-0000-4000-8000-${String(++count).padStart(12, "0")}`,
  title: "Buy milk", notes: "", dueDay: today, dueTime: null, priority: "normal", category: null, project: null, repeat: null,
  reminderMinutes: null, steps: [], completedAt: null, createdAt: "2026-12-01T00:00:00.000Z", isSample: false, group: null, assignee: null, completedBy: null, canDelete: true, ...fields,
});
const project = (fields: Partial<Project>): Project => ({
  id: "00000000-0000-4000-9000-000000000001", name: "Trip", deadline: null, finishedAt: null, todoCount: 0, doneCount: 0,
  createdAt: "2026-12-01T00:00:00.000Z", isSample: false, group: null, sharedBy: null, canDelete: true, canStopSharing: false, ...fields,
});
const titles = (todos: Todo[] | undefined) => todos?.map(({ title }) => title);

describe("the lists of the page To-dos", () => {
  test("late ones are still to do today, and each one is in the right list", () => {
    const lists = todoListsOf(
      [
        todo({ title: "someday", dueDay: null }), todo({ title: "later", dueDay: "2027-01-05" }), todo({ title: "tomorrow", dueDay: "2027-01-01" }),
        todo({ title: "evening", dueTime: "20:00" }), todo({ title: "late", dueDay: "2026-12-29" }), todo({ title: "today without a time" }),
        todo({ title: "today and important", priority: "high" }),
        todo({ title: "done", completedAt: "2026-12-31T05:00:00.000Z" }), todo({ title: "done yesterday", completedAt: "2026-12-30T17:59:00.000Z" }),
      ],
      { timeZone: dhaka, now },
    );
    expect(lists.map(({ name, todos }) => [name, titles(todos)])).toEqual([
      ["Still to do", ["late", "evening", "today and important", "today without a time"]],
      ["Done today", ["done"]],
      ["Tomorrow", ["tomorrow"]],
      ["Later", ["later"]],
      ["Without a date", ["someday"]],
    ]);
  });

  test("today is the day of the person, not of the server", () => {
    const lists = (timeZone: string) => todoListsOf([todo({ dueDay: "2027-01-01" })], { timeZone, now: new Date("2026-12-31T19:00:00Z") });
    expect(lists(dhaka)[0]?.name).toBe("Still to do");
    expect(lists("Europe/London")[0]?.name).toBe("Tomorrow");
  });
});

test("the line below a title says only what the page does not say already", () => {
  const football = todo({
    dueDay: "2027-01-01", dueTime: "17:30", repeat: { every: "week", weekdays: [5], until: null },
    project: { id: "p", name: "Trip" }, category: { id: "c", name: "Health" },
  });
  expect(todoDetail(football, { today })).toBe("Tomorrow, 5:30 pm, every Friday, Trip, Health");
  expect(todoDetail(football, { today, day: "2027-01-01", isInProject: true })).toBe("5:30 pm, every Friday, Health");
  expect(todoDetail(todo({ dueDay: null }), { today })).toBe("");
});

test("quick changes are shown on top, each on its own to-do and step", () => {
  const steps = [{ id: "s1", title: "Pack", isDone: false }, { id: "s2", title: "Go", isDone: false }];
  const [first, second] = [todo({ steps }), todo({})];
  const shown = withTicks([first, second], [
    { id: first.id, change: { stepId: "s2", isDone: true } },
    { id: second.id, change: { isDone: true, at: "2026-12-31T12:00:00.000Z" } },
    { id: first.id, change: { stepId: "s1", isDone: true } },
    { id: first.id, change: { stepId: "s2", isDone: false } },
  ]);
  expect(shown[0]).toEqual({ ...first, steps: [{ ...steps[0], isDone: true }, steps[1]] });
  expect(shown[1]?.completedAt).toBe("2026-12-31T12:00:00.000Z");
});

describe("the calendar", () => {
  const nothing = { todos: [], projects: [], habitDays: [], entries: [] };
  const days = { from: "2026-12-01", to: "2027-01-10", today };

  test("has to-dos and deadlines, sorted by time", () => {
    const items = calendarItems(
      { todos: [todo({ title: "evening", dueTime: "20:00" }), todo({ title: "any time" }), todo({ title: "no date", dueDay: null })], projects: [project({ deadline: today })], habitDays: [], entries: [] },
      days,
    );
    expect([...items.keys()]).toEqual([today]);
    expect(items.get(today)?.map(({ kind, title }) => [kind, title])).toEqual([["todo", "evening"], ["project", "Trip"], ["todo", "any time"]]);
  });

  test("a repeating to-do is on its later days too, but not on those that were missed", () => {
    const late = todo({ dueDay: "2026-12-29", repeat: { every: "day", until: "2027-01-02" } });
    const items = calendarItems({ ...nothing, todos: [late] }, days);
    expect([...items].map(([day, [item]]) => [day, item?.isComing])).toEqual([["2026-12-29", false], ["2027-01-01", true], ["2027-01-02", true]]);
  });

  test("a finished one is only on its own day", () => {
    const done = todo({ repeat: { every: "day", until: null }, completedAt: "2026-12-31T05:00:00.000Z" });
    expect([...calendarItems({ ...nothing, todos: [done] }, days).keys()]).toEqual([today]);
  });

  test("a habit is on the days when it was done, and on today until it is", () => {
    const day = (one: string, count: number) => ({ day: one, count, goal: 8 });
    const habit = { id: "1", name: "Water", reminderTime: "20:00", isStopped: false, days: [day("2026-12-29", 8), day("2026-12-30", 7), day(today, 3)] };
    const daysOf = (change: object, range = days) =>
      [...calendarItems({ ...nothing, habitDays: [{ ...habit, ...change }] }, range)].map(([one, [item]]) => [one, item?.isDone, item?.time]);
    expect(daysOf({})).toEqual([["2026-12-29", true, "20:00"], [today, false, "20:00"]]);
    expect(daysOf({ days: [day(today, 9)] })).toEqual([[today, true, "20:00"]]);
    expect(daysOf({ isStopped: true })).toEqual([["2026-12-29", true, "20:00"]]);
    expect(daysOf({ days: [] }, { ...days, from: "2027-01-01" })).toEqual([]);
  });

  test("money stands with its amount and its currency", () => {
    const entries = [anEntry({ note: "Tea", time: "17:00" }), anEntry({ kind: "income", currency: "USD", amount: 250 }), anEntry({ day: "2026-11-30" })];
    const items = calendarItems({ ...nothing, entries, todos: [todo({ title: "any time" })] }, days);
    expect([...items.keys()]).toEqual([today]);
    expect(items.get(today)?.map((item) => [calendarTime(item), item.title, item.amount])).toEqual([
      ["5:00 pm", "Tea", "৳180"], ["Any time", "any time", null], ["Money", "Income", "+$2.50"],
    ]);
  });
});

test("the project with the next deadline is first, and finished ones are last", () => {
  const all = [
    project({ name: "finished", deadline: "2026-01-01", finishedAt: "2026-12-01T00:00:00.000Z" }), project({ name: "no deadline" }),
    project({ name: "far", deadline: "2027-05-01" }), project({ name: "near", deadline: "2027-01-02" }),
  ];
  expect(all.sort(projectOrder).map(({ name }) => name)).toEqual(["near", "far", "no deadline", "finished"]);
});

describe("reminders", () => {
  test.each([
    ["at the time", "17:30", 0, "2027-01-01T11:30:00Z"],
    ["10 minutes before", "17:30", 10, "2027-01-01T11:20:00Z"],
    ["1 hour before, on the day before", "00:30", 60, "2026-12-31T17:30:00Z"],
    ["1 day before", "17:30", 1440, "2026-12-31T11:30:00Z"],
    ["at 9 am without a time", null, 0, "2027-01-01T03:00:00Z"],
    ["1 day before without a time", null, 1440, "2026-12-31T03:00:00Z"],
  ])("come %s", (_, time, minutes, moment) => {
    expect(reminderMoment("2027-01-01", time, minutes, dhaka)).toEqual(new Date(moment));
  });

  test("1 day before is the same time on the clock, also when the clock changes in between", () => {
    // New York sets its clocks forward on 14 March 2027 at 2 am.
    expect(reminderMoment("2027-03-14", "09:00", 1440, "America/New_York")).toEqual(new Date("2027-03-13T14:00:00Z"));
    expect(reminderMoment("2027-03-15", "09:00", 1440, "America/New_York")).toEqual(new Date("2027-03-14T13:00:00Z"));
  });

  test("only open ones in the future remind, the earliest first", () => {
    const todos = [
      todo({ title: "tomorrow", dueDay: "2027-01-01", dueTime: "08:00", reminderMinutes: 0 }),
      todo({ title: "tonight", dueTime: "20:00", reminderMinutes: 60 }), todo({ title: "over", dueTime: "09:00", reminderMinutes: 0 }),
      todo({ title: "done", dueTime: "21:00", reminderMinutes: 0, completedAt: now.toISOString() }), todo({ title: "without", dueTime: "21:00" }),
      todo({ title: "next year", dueDay: "2027-12-31", reminderMinutes: 0 }),
    ];
    const reminders = nextReminders({ todos, habits: [] }, { timeZone: dhaka, now });
    expect(reminders.map(({ title, body, at }) => [title, body, at.toISOString()])).toEqual([
      ["tonight", "Today at 8:00 pm", "2026-12-31T13:00:00.000Z"],
      ["tomorrow", "Today at 8:00 am", "2027-01-01T02:00:00.000Z"],
      ["next year", "Today", "2027-12-31T03:00:00.000Z"],
    ]);
  });

  test("a repeating one reminds on its next days too, and never more than a phone can keep", () => {
    const daily = (title: string) => todo({ title, dueTime: "20:00", repeat: { every: "day", until: null }, reminderMinutes: 0 });
    expect(nextReminders({ todos: [daily("one")], habits: [] }, { timeZone: dhaka, now })).toHaveLength(31);
    const many = nextReminders({ todos: [daily("one"), daily("two")], habits: [] }, { timeZone: dhaka, now });
    expect(many).toHaveLength(50);
    expect(new Set(many.map(({ key }) => key)).size).toBe(50);
  });
});

test("a new to-do needs only a title, and bad values are explained", () => {
  expect(newTodoSchema.parse({ title: "  Buy milk " })).toEqual({
    title: "Buy milk", notes: "", dueDay: null, dueTime: null, priority: "normal", categoryId: null, projectId: null, repeat: null, reminderMinutes: null, steps: [],
  });
  const messages = (input: object) => newTodoSchema.safeParse({ title: "x", ...input }).error?.issues.map(({ message }) => message);
  expect(messages({ title: " " })).toEqual(["Please write what you want to do."]);
  expect(messages({ dueDay: "2027-02-30" })).toEqual(["Please choose a date from the calendar."]);
  expect(messages({ repeat: { every: "week", weekdays: [], until: null } })).toEqual(["Please choose at least one day."]);
  expect(messages({ reminderMinutes: 7 })).toEqual(["Please choose from the list."]);
});

describe("the form for a to-do", () => {
  const change = (...changes: Partial<TodoForm>[]) => changes.reduce(changeTodoForm, emptyTodoForm({ title: "x" }));

  test("gives back what it was filled with", () => {
    const full = todo({
      title: "Rent", notes: "In cash", dueDay: "2027-01-01", dueTime: "20:00", priority: "high", reminderMinutes: 1440,
      category: { id: "11111111-1111-4111-8111-111111111111", name: "Home" }, project: { id: "22222222-2222-4222-8222-222222222222", name: "Flat" },
      repeat: { every: "week", weekdays: [1, 5], until: "2027-12-31" }, steps: [{ id: "33333333-3333-4333-8333-333333333333", title: "one", isDone: true }],
    });
    const { category, project, steps, title, notes, dueDay, dueTime, priority, repeat, reminderMinutes } = full;
    const input = todoInputOf(todoFormOf(full));
    expect(input).toEqual({
      title, notes, dueDay, dueTime, priority, repeat, reminderMinutes, categoryId: category!.id, projectId: project!.id, assigneeId: null, steps: steps.map(({ id, title }) => ({ id, title })),
    });
    expect(newTodoSchema.safeParse(input).success).toBe(true);
  });

  test("starts every week with the weekday of the date, and follows the date until more days are chosen", () => {
    expect(change({ dueDay: "2026-12-31" }, { every: "week" }).weekdays).toEqual([4]);
    expect(change({ dueDay: "2026-12-31" }, { every: "week" }, { dueDay: "2027-01-01" }).weekdays).toEqual([5]);
    expect(change({ dueDay: "2026-12-31" }, { every: "week" }, { weekdays: [1, 4] }, { dueDay: "2027-01-01" }).weekdays).toEqual([1, 4]);
  });

  test("keeps only a reminder that fits, and offers no other", () => {
    expect(change({ dueDay: "2026-12-31", dueTime: "20:00" }, { reminder: "10" }, { dueTime: "" }).reminder).toBe("0");
    expect(change({ dueDay: "2026-12-31", dueTime: "20:00" }, { reminder: "1440" }, { dueTime: "" }).reminder).toBe("1440");
    expect(reminderOptions("").map(({ name }) => name)).toEqual(["No reminder", "On the day at 9:00 am", "1 day before at 9:00 am"]);
    expect(reminderOptions("20:00")).toHaveLength(5);
  });

  test("leaves out what needs a date, and empty steps", () => {
    const form = change({ dueTime: "20:00", every: "day", reminder: "0", steps: [{ key: "a", title: " " }, { key: "b", title: "real" }] });
    expect(todoInputOf(form)).toMatchObject({ dueDay: null, dueTime: null, repeat: null, reminderMinutes: null, steps: [{ title: "real" }] });
  });
});

describe("the texts about samples", () => {
  const samples = { todos: 25, projects: 2, habits: 3, entries: 1, groups: 2, changed: 0 };

  test("count them, and say what happens to changed ones", () => {
    expect(planTexts.removeSamples(samples)).toBe("Remove 33 samples");
    expect(planTexts.samples(samples)).toContain("You have 25 to-dos, 2 projects, 3 habits, 1 money entry and 2 groups as examples.");
    expect(planTexts.samples({ ...samples, projects: 0, habits: 0, entries: 0, groups: 0 })).toContain("You have 25 to-dos as examples.");
    expect(planTexts.samplesChanged({ ...samples, changed: 1, groups: 0 })).toBe("You have changed or ticked off 1 of them. It is deleted too.");
    expect(planTexts.samplesChanged({ ...samples, changed: 3 })).toMatch(/^You have changed or ticked off 3 of them. These are deleted too. The sample groups go with everything/);
  });

  test("say which parts are missing", () => {
    expect(missingSamples(samples)).toEqual([]);
    expect(planTexts.missingSamples({ ...samples, habits: 0, entries: 0 })).toBe("There are also examples for habits and money.");
    expect(missingSamples({ ...samples, todos: 0 })).toEqual([]);
  });
});

describe("the to-dos of today on Home", () => {
  test("are the open ones until today and the ones that were done today", () => {
    const now = new Date("2026-12-31T12:00:00.000Z");
    const todos = [
      todo({ title: "evening", dueTime: "20:00" }), todo({ title: "afternoon", dueTime: "17:30" }), todo({ title: "late", dueDay: "2026-12-30" }),
      todo({ title: "tomorrow", dueDay: "2027-01-01" }), todo({ title: "no date", dueDay: null }),
      todo({ title: "done", completedAt: "2026-12-31T05:00:00.000Z" }), todo({ title: "done last", dueDay: null, completedAt: "2026-12-31T06:00:00.000Z" }),
      // It was the 30th in Dhaka still.
      todo({ title: "done yesterday", completedAt: "2026-12-30T17:59:00.000Z" }),
    ];
    const { open, done, text } = todayTodos(todos, { timeZone: "Asia/Dhaka", now });
    expect([open.map(({ title }) => title), done.map(({ title }) => title), text]).toEqual([["late", "afternoon", "evening"], ["done last", "done"], "2/5"]);
    expect([nextText(open[0]!), nextText(open[1]!)]).toEqual(["Next, any time today", "Next, at 5:30 pm"]);
    expect(todayTodos([], { timeZone: "Asia/Dhaka", now }).text).toBe("0/0");
  });
});
