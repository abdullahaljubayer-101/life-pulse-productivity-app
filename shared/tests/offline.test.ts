import { beforeEach, describe, expect, it } from "vitest";
import {
  ApiError,
  calendarAnswer,
  categoriesAnswer,
  changeSchema,
  emptyPlanData,
  entryAnswer,
  habitAnswer,
  homeAnswer,
  moneyAnswer,
  newestParts,
  newId,
  nextIdOf,
  notSavedTitle,
  offlineBarText,
  playAll,
  playChange,
  projectAnswer,
  room,
  searchAnswer,
  streakOf,
  todoAnswer,
  todosAnswer,
  type Change,
  type ChangeKind,
  type ChangeOf,
  type PlanData,
  type Viewer,
} from "../src/index.ts";

const timeZone = "Asia/Dhaka";
/** At noon in Dhaka. */
const noon = (day: string) => `${day}T06:00:00.000Z`;
const viewer = (day: string): Viewer => ({ timeZone, currency: "BDT", now: new Date(noon(day)) });

let data: PlanData;
beforeEach(() => {
  data = emptyPlanData();
});

const change = <Kind extends ChangeKind>(kind: Kind, rowId: string, input: object, at: string): Change =>
  changeSchema.parse({ id: newId(), at, timeZone, kind, rowId, input });
/** Plays one change and gives the id of what it is about. */
function play<Kind extends ChangeKind>(kind: Kind, input: Partial<ChangeOf<Kind>["input"]> & object, day = "2027-01-31", rowId = newId()): string {
  playChange(data, change(kind, rowId, input, noon(day)));
  return rowId;
}
const todo = (id: string) => data.todos.get(id)!;

describe("a change in two places", () => {
  it("is looked at part by part, and the newest one of each part wins", () => {
    const times = { title: noon("2027-01-03"), notes: noon("2027-01-01") };
    const later = newestParts(times, { title: "Phone", notes: "Phone", priority: "high", dueDay: undefined }, noon("2027-01-02"));
    expect(later.change).toEqual({ notes: "Phone", priority: "high" });
    expect(later.times).toEqual({ title: noon("2027-01-03"), notes: noon("2027-01-02"), priority: noon("2027-01-02") });
  });
});

describe("to-dos without internet", () => {
  it("can be added, changed, ticked off and removed", () => {
    const stepId = newId();
    const id = play("todo.add", { title: "Pack", steps: [{ id: stepId, title: "Shirts" }], dueDay: "2027-02-01", dueTime: "08:00" });
    play("todo.change", { title: "Pack the bag", reminderMinutes: 10 }, undefined, id);
    play("todo.step", { stepId, isDone: true }, undefined, id);
    expect(todo(id)).toMatchObject({ title: "Pack the bag", reminderMinutes: 10, steps: [{ id: stepId, title: "Shirts", isDone: true }] });

    play("todo.change", { dueDay: null }, undefined, id);
    expect(todo(id)).toMatchObject({ dueDay: null, dueTime: null, reminderMinutes: null });

    play("todo.done", { isDone: true }, undefined, id);
    expect(todosAnswer(data, viewer("2027-01-31")).todos).toHaveLength(1);
    expect(todosAnswer(data, viewer("2027-02-01")).todos).toHaveLength(0);
    play("todo.remove", {}, undefined, id);
    expect(data.todos.size).toBe(0);
  });

  it("come again when they repeat, also over the end of a month, and the next one goes with the tick", () => {
    const id = play("todo.add", { title: "Rent", dueDay: "2027-01-31", repeat: { every: "month", until: null }, steps: [{ id: newId(), title: "Pay" }] });
    play("todo.done", { isDone: true }, "2027-01-31", id);
    const next = nextIdOf(id);
    expect(todo(next)).toMatchObject({ dueDay: "2027-02-28", completedAt: null, followsId: id });
    play("todo.done", { isDone: true }, "2027-02-28", next);
    expect(todo(nextIdOf(next)).dueDay).toBe("2027-03-31");

    play("todo.done", { isDone: false }, "2027-02-28", next);
    expect([...data.todos.keys()]).toEqual([id, next]);
    // This one is in use already, so it goes on alone.
    play("todo.change", { title: "Rent of February" }, "2027-02-28", next);
    play("todo.done", { isDone: false }, "2027-02-28", id);
    expect(todo(id).repeat).toBeNull();
    expect(todo(next).followsId).toBeNull();

    // Its next id is taken, and nothing that is there is lost.
    play("todo.change", { repeat: { every: "month", until: null } }, "2027-02-28", id);
    play("todo.done", { isDone: true }, "2027-02-28", id);
    expect(todo(next).title).toBe("Rent of February");
    expect(todo(nextIdOf(next))).toMatchObject({ title: "Rent", dueDay: "2027-03-31" });
  });

  it("stop at the room that there is", () => {
    for (let count = 0; count < room.openTodos; count += 1) play("todo.add", { title: `${count}` });
    expect(() => play("todo.add", { title: "One more" })).toThrow("There is room for 500 open to-dos. Please finish or delete some first.");
    expect(data.todos.size).toBe(room.openTodos);
  });

  it("do nothing when the to-do was deleted in another place", () => {
    const gone = newId();
    play("todo.change", { title: "Late" }, undefined, gone);
    play("todo.done", { isDone: true }, undefined, gone);
    play("todo.step", { stepId: newId(), isDone: true }, undefined, gone);
    expect(data.todos.size).toBe(0);
  });
});

describe("projects and categories without internet", () => {
  it("count their to-dos, and leave them without a project or go with them", () => {
    const project = play("project.add", { name: "Trip", deadline: "2027-02-10" });
    const first = play("todo.add", { title: "Tickets", projectId: project });
    play("todo.done", { isDone: true }, undefined, first);
    expect(projectAnswer(data, viewer("2027-01-31"), project)).toMatchObject({ project: { todoCount: 1, doneCount: 1 }, todos: [{ project: { name: "Trip" } }] });

    play("project.change", { isFinished: true }, undefined, project);
    expect(data.projects.get(project)!.finishedAt).toBe(noon("2027-01-31"));
    // Somebody has added one in another place later. It stays.
    const later = play("todo.add", { title: "Later", projectId: project }, "2027-02-02");
    play("project.remove", { todos: "delete" }, "2027-02-01", project);
    expect([...data.todos.values()]).toMatchObject([{ id: later, projectId: null }]);
    expect(projectAnswer(data, viewer("2027-01-31"), project)).toBeNull();
  });

  it("have one name for each category, and a deleted one leaves no name", () => {
    const home = play("category.add", { name: "Home" });
    expect(() => play("category.add", { name: "home" })).toThrow("You have a category with this name already.");
    play("category.add", { name: "Home", kind: "spending" });
    const work = play("category.add", { name: "Work" });
    expect(() => play("category.rename", { name: "HOME" }, undefined, work)).toThrow("already");
    play("category.rename", { name: "Garden" }, undefined, home);
    expect(categoriesAnswer(data)).toMatchObject({ categories: [{ name: "Garden" }, { name: "Work" }], money: [{ name: "Home", kind: "spending" }] });

    play("todo.add", { title: "Water", categoryId: home });
    play("category.remove", {}, undefined, home);
    expect(todosAnswer(data, viewer("2027-01-31")).todos[0]!.category).toBeNull();
  });
});

describe("habits without internet", () => {
  const streak = (id: string, day: string) => streakOf(habitAnswer(data, viewer(day), id)!.habits[0]!, day);

  it("keep their streak over midnight and over the end of a month", () => {
    const id = play("habit.add", { name: "Walk" }, "2027-01-20");
    for (const day of ["2027-01-20", "2027-01-21", "2027-01-22", "2027-01-23", "2027-01-24", "2027-01-25", "2027-01-26", "2027-01-27"]) {
      play("habit.tick", { day, isDone: true }, day, id);
    }
    for (const day of ["2027-01-28", "2027-01-29", "2027-01-30", "2027-01-31"]) play("habit.tick", { day, isDone: true }, day, id);
    expect(streak(id, "2027-01-31")).toBe(12);
    expect(streak(id, "2027-02-01")).toBe(12);
    play("habit.tick", { day: "2027-02-01", isDone: true }, "2027-02-01", id);
    expect(streak(id, "2027-02-01")).toBe(13);
    expect(habitAnswer(data, viewer("2027-02-08"), id)!.habits[0]).toMatchObject({ longestStreak: 13 });
    expect(streak(id, "2027-02-03")).toBe(0);
  });

  it("count every tap, and can only change the last days", () => {
    const id = play("habit.add", { name: "Water", goal: 8 });
    for (let count = 0; count < 3; count += 1) play("habit.tap", { day: "2027-01-31", add: 1 }, undefined, id);
    play("habit.tap", { day: "2027-01-31", add: -1 }, undefined, id);
    expect(habitAnswer(data, viewer("2027-01-31"), id)!.habits[0]!.days.at(-1)).toEqual({ day: "2027-01-31", count: 2, goal: 8, isEarlier: false });
    expect(() => play("habit.tap", { day: "2027-01-01", add: 1 }, undefined, id)).toThrow("You can change today and the 7 days before.");
  });

  it("start a new streak after a stop, and the longest one stays", () => {
    const id = play("habit.add", { name: "Read" }, "2027-01-28");
    for (const day of ["2027-01-28", "2027-01-29"]) play("habit.tick", { day, isDone: true }, day, id);
    play("habit.change", { isStopped: true }, "2027-01-30", id);
    expect(() => play("habit.tick", { day: "2027-01-31", isDone: true }, "2027-01-31", id)).toThrow("This habit is stopped.");
    // It was still running at that moment.
    play("habit.tick", { day: "2027-01-29", isDone: true }, "2027-01-29", id);
    play("habit.change", { isStopped: false, goal: 2 }, "2027-01-31", id);
    expect(data.habits.get(id)).toMatchObject({ round: 2, stoppedAt: null });
    expect(streak(id, "2027-01-31")).toBe(0);
    expect(habitAnswer(data, viewer("2027-01-31"), id)!.habits[0]!.longestStreak).toBe(2);
    play("habit.remove", {}, undefined, id);
    expect([data.habits.size, data.habitDays.size]).toEqual([0, 0]);
  });
});

describe("money without internet", () => {
  it("has the right budget and sums over the end of a month", () => {
    const food = play("category.add", { name: "Food", kind: "spending" });
    const person = newId();
    play("budget.set", { month: "2027-01", amount: 2_000_000, currency: "BDT" }, "2027-01-31", person);
    const lunch = play("entry.add", { kind: "spending", amount: 25_000, currency: "BDT", day: "2027-01-31", categoryId: food });
    play("entry.add", { kind: "spending", amount: 10_000, currency: "BDT", day: "2027-02-01" }, "2027-02-01");
    play("entry.add", { kind: "income", amount: 90_000, currency: "BDT", day: "2027-02-01" }, "2027-02-01");
    play("entry.add", { kind: "spending", amount: 100, currency: "USD", day: "2027-02-01" }, "2027-02-01");

    expect(homeAnswer(data, viewer("2027-01-31")).money).toMatchObject({ month: "2027-01", spent: 25_000, budget: 2_000_000, byCategory: [{ category: { name: "Food" }, spent: 25_000 }] });
    expect(homeAnswer(data, viewer("2027-02-01")).money).toMatchObject({ month: "2027-02", spent: 10_000, income: 90_000, budget: 2_000_000 });
    const february = moneyAnswer(data, viewer("2027-02-01"), "2027-02");
    expect(february.entries).toHaveLength(2);
    expect(february.otherCurrencies).toEqual(["USD"]);
    expect(february.months.slice(-2)).toEqual([
      { month: "2027-01", spent: 25_000, income: 0 },
      { month: "2027-02", spent: 10_000, income: 90_000 },
    ]);

    // Spending and income have categories of their own.
    play("entry.change", { kind: "income" }, undefined, lunch);
    expect(data.entries.get(lunch)).toMatchObject({ kind: "income", categoryId: null });
  });

  it("takes no day and no month that is still to come", () => {
    const entry = { kind: "spending", amount: 100, currency: "BDT" } as const;
    expect(() => play("entry.add", { ...entry, day: "2027-02-01" })).toThrow("Please choose today or an earlier day.");
    expect(() => play("budget.set", { month: "2027-02", amount: 1, currency: "BDT" })).toThrow("Please choose this month or an earlier one.");
  });
});

describe("the pages without internet", () => {
  it("find things by their words, and show them in the calendar", () => {
    const id = play("todo.add", { title: "Buy milk", dueDay: "2027-02-03", notes: "From the corner shop" });
    play("project.add", { name: "Shop", deadline: "2027-02-05" });
    play("habit.add", { name: "Shopping list" });
    play("entry.add", { kind: "spending", amount: 100, currency: "BDT", day: "2027-01-30", note: "Coffee shop" });
    const found = searchAnswer(data, viewer("2027-01-31"), "SHOP");
    expect([found.todos.length, found.projects.length, found.habits.length, found.entries.length]).toEqual([1, 1, 1, 1]);
    expect(searchAnswer(data, viewer("2027-01-31"), "tea")).toEqual({ todos: [], projects: [], habits: [], entries: [], groups: [] });

    const calendar = calendarAnswer(data, viewer("2027-01-31"), "2027-02-01", "2027-02-28");
    expect(calendar.todos.map((one) => one.id)).toEqual([id]);
    expect([calendar.projects.length, calendar.entries.length, calendar.habitDays[0]!.days.length]).toEqual([1, 0, 0]);
  });

  it("say when a single thing is not here", () => {
    for (const answer of [todoAnswer, projectAnswer, habitAnswer, entryAnswer]) expect(answer(data, viewer("2027-01-31"), newId())).toBeNull();
  });

  it("show the waiting list on top, without what a rule does not allow", () => {
    const [first, late] = [newId(), newId()];
    playAll(data, [
      change("todo.add", first, { title: "Stays" }, noon("2027-01-31")),
      change("entry.add", late, { kind: "spending", amount: 1, currency: "BDT", day: "2027-02-09" }, noon("2027-01-31")),
      change("todo.change", first, { title: "Stays here" }, noon("2027-01-31")),
    ]);
    expect(todo(first).title).toBe("Stays here");
    expect(data.entries.size).toBe(0);
  });
});

describe("a page with hundreds of to-dos", () => {
  it("gets the same object for each to-do that has not changed, so it draws only the other ones", () => {
    const category = play("category.add", { kind: "todo", name: "Home" });
    const [first, second] = [play("todo.add", { title: "First", categoryId: category }), play("todo.add", { title: "Second" })];
    const shown = () => new Map(todosAnswer(data, viewer("2027-01-31")).todos.map((one) => [one.id, one]));
    const before = shown();
    play("todo.change", { title: "New title" }, "2027-01-31", second);
    const after = shown();
    expect(after.get(first)).toBe(before.get(first));
    expect(after.get(second)).toMatchObject({ title: "New title" });
    play("category.rename", { name: "Flat" }, "2027-01-31", category);
    expect(shown().get(first)!.category).toEqual({ id: category, name: "Flat" });
    play("category.remove", {}, "2027-01-31", category);
    expect(shown().get(first)!.category).toBeNull();
  });
});

describe("the words for what is not on the server", () => {
  const today = "2027-01-31";
  const bar = (fields: Partial<Parameters<typeof offlineBarText>[0]>) =>
    offlineBarText({ isConnected: true, problem: null, waitingCount: 0, refusedCount: 0, ...fields });
  const problem = (code: string) => new ApiError(code, "Text of the API");

  it("has one line for the bar, and none when everything is sent or on its way", () => {
    expect(bar({})).toBeNull();
    expect(bar({ waitingCount: 3 })).toBeNull();
    expect(bar({ isConnected: false })).toBe("No internet.");
    expect(bar({ isConnected: false, problem: problem("no_connection"), waitingCount: 3 })).toBe("No internet. 3 changes wait.");
    expect(bar({ problem: problem("no_connection"), waitingCount: 1 })).toBe("The server cannot be reached. 1 change waits.");
    expect(bar({ problem: problem("internal_error") })).toBe("The server has a problem.");
    expect(bar({ refusedCount: 1 })).toBe("1 change could not be saved.");
    expect(bar({ isConnected: false, waitingCount: 2, refusedCount: 4 })).toBe("No internet. 2 changes wait. 4 changes could not be saved.");
  });

  it("names every kind of change, also when its row is not on the phone any more", () => {
    const category = play("category.add", { kind: "spending", name: "Books" });
    const project = play("project.add", { name: "Garden" });
    const walk = play("habit.add", { name: "Walk" });
    const tea = play("todo.add", { title: "Tea", steps: [{ id: newId(), title: "Water" }] });
    const entry = play("entry.add", { kind: "spending", amount: 12_000, currency: "BDT", day: today, note: "Bus" });
    const step = todo(tea).steps[0]!.id;
    const title = (kind: ChangeKind, rowId: string, input: object, from: PlanData | null = data) =>
      notSavedTitle({ id: "1", code: "not_allowed", message: "No", changes: [change(kind, rowId, input, noon(today))] }, from, today);

    expect([
      title("category.add", newId(), { kind: "income", name: "Salary" }),
      title("category.rename", category, { name: "Novels" }),
      title("category.remove", category, {}),
      title("project.add", newId(), { name: "Trip" }),
      title("project.change", project, { isFinished: true }),
      title("project.remove", project, {}),
      title("todo.add", newId(), { title: "Cake" }),
      title("todo.change", tea, { title: "Green tea" }),
      title("todo.step", tea, { stepId: step, isDone: true }),
      title("todo.done", tea, { isDone: false }),
      title("todo.remove", tea, {}),
      title("habit.add", newId(), { name: "Swim" }),
      title("habit.change", walk, { isActive: false }),
      title("habit.tick", walk, { day: today, isDone: true }),
      title("habit.tap", walk, { day: "2027-01-30", add: 1 }),
      title("habit.remove", walk, {}),
      title("entry.add", newId(), { kind: "income", amount: 500_000, currency: "BDT", day: today }),
      title("entry.change", entry, { note: "Train" }),
      title("entry.remove", entry, {}),
      title("budget.set", newId(), { month: "2027-01", amount: null, currency: "BDT" }),
    ]).toMatchInlineSnapshot(`
      [
        "New category: Salary",
        "New name of a category: Novels",
        "Deleted category: Books",
        "New project: Trip",
        "Changed project: Garden",
        "Deleted project: Garden",
        "New to-do: Cake",
        "Changed to-do: Green tea",
        "Ticked off: Tea",
        "Opened again: Tea",
        "Deleted to-do: Tea",
        "New habit: Swim",
        "Changed habit: Walk",
        "Habit on Sunday, 31 January: Walk",
        "Habit on Saturday, 30 January: Walk",
        "Deleted habit: Walk",
        "New income: ৳5,000",
        "Changed money entry: ৳120, Train",
        "Deleted money entry: ৳120, Bus",
        "Budget for January: none",
      ]
    `);
    expect(title("habit.tick", walk, { day: today, isDone: true }, null)).toMatchInlineSnapshot(`"Habit on Sunday, 31 January"`);
    expect(title("entry.remove", newId(), {})).toBe("Deleted money entry");
  });
});
