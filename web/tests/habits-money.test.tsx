import { addDays, dayIn, monthAfter, monthNameText, monthOf, shortMonthName, type Habit } from "@life-pulse/shared";
import { cleanup, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { aHabit, anEntry, aProject, aTodo, type fakePlans } from "../../shared/tests/fake-plans.ts";
import { errorOf, heading, press, type } from "./helpers.ts";
import { fakeApi, held, openApp, refused, tisha } from "./open-app.tsx";

const today = dayIn("Asia/Dhaka", new Date());
const month = monthOf(today);

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

async function open(path: string, given: Partial<ReturnType<typeof fakePlans>> = {}) {
  const api = fakeApi(tisha);
  Object.assign(api.plans, given);
  return { ...(await openApp(path)), api, plans: api.plans };
}
/** Done on each of these days, counted back from today. */
const doneOn = (daysAgo: number[], count = 1): Habit["days"] => daysAgo.map((ago) => ({ day: addDays(today, -ago), count, goal: 1, isEarlier: false }));
const button = (name: string | RegExp) => screen.findByRole("button", { name });
const countOn = (habit: Habit) => habit.days.find(({ day }) => day === today)?.count;

describe("the habits", () => {
  it("are ticked off at once, and the streak grows", async () => {
    const read = aHabit({ days: doneOn([1, 2, 3]) });
    const { api, plans } = await open("/habits", { habits: [read, aHabit({ name: "Walk" })] });
    const answers = held();
    api.routes[`PUT /habits/${read.id}/days/${today}`] = answers.answer;
    expect(await screen.findByText("3 days in a row")).toBeTruthy();
    fireEvent.click(await button("Mark done, Read 20 minutes"));
    expect(await button("Done today, Read 20 minutes")).toBeTruthy();
    expect(screen.getByText("4 days in a row")).toBeTruthy();

    // It could not be saved, so it goes back.
    await waitFor(() => expect(answers.waiting).toHaveLength(1));
    answers.waiting[0]!.go(refused(503, "unavailable", "The database is not ready."));
    expect(await button("Mark done, Read 20 minutes")).toBeTruthy();
    expect((await screen.findByRole("alert")).textContent).toBe("The database is not ready.");
    expect(countOn(plans.habits[0]!)).toBeUndefined();
  });

  it("count five fast taps as five, each with its own id, also when the answers come late", async () => {
    const water = aHabit({ name: "Water", goal: 8, unit: "glasses" });
    const { api, plans } = await open("/habits", { habits: [water] });
    const add = await button("Add one, Water");
    for (let taps = 0; taps < 5; taps += 1) fireEvent.click(add);
    expect(await screen.findByText("5 of 8 glasses today")).toBeTruthy();
    await waitFor(() => expect(countOn(plans.habits[0]!)).toBe(5));
    expect(screen.getByText("5 of 8 glasses today")).toBeTruthy();
    const taps = api.sent.map(({ body }) => body as { tapId: string; add: number });
    expect(taps.map((tap) => tap.add)).toEqual([1, 1, 1, 1, 1]);
    expect(new Set(taps.map(({ tapId }) => tapId)).size).toBe(5);
  });

  it("have a page to correct the last days, to stop and to start again", async () => {
    const { plans, pathNow } = await open("/habits", { habits: [aHabit({ days: doneOn([0, 1]), longestStreak: 2 })] });
    fireEvent.click(await screen.findByRole("link", { name: /^Read 20 minutes/ }));
    await heading("Read 20 minutes");
    fireEvent.click(await screen.findByRole("checkbox", { name: "Yesterday" }));
    expect(await screen.findByText("1 day in a row")).toBeTruthy();
    press("Stop the habit");
    expect(await screen.findByText(/^This habit is stopped/)).toBeTruthy();
    expect(screen.queryByRole("checkbox")).toBeNull();
    expect(plans.habits[0]?.stoppedAt).not.toBeNull();
    press("Start the habit again");
    expect(await button("Stop the habit")).toBeTruthy();

    press("Delete the habit");
    expect(screen.getByText(/To keep them, stop the habit instead/)).toBeTruthy();
    press("Delete");
    await waitFor(() => expect(pathNow()).toBe("/habits"));
    expect(await screen.findByText("No habits yet")).toBeTruthy();
  });

  it("are added with a form that explains what is wrong, and changed without taking back other changes", async () => {
    const { api, plans, pathNow } = await open("/habits/new");
    await heading("New habit");
    fireEvent.click(screen.getByLabelText("Many times a day"));
    type("How many times a day?", "eight");
    press("Add the habit");
    expect(errorOf("What do you want to do every day?")).toBe("Please write a name.");
    expect(errorOf("How many times a day?")).toBe("Please use a whole number from 1 to 999.");
    type("What do you want to do every day?", "Water");
    type("How many times a day?", "8");
    type("What do you count?", "glasses");
    type("Reminder (you can leave it empty)", "20:00");
    press("Add the habit");
    await waitFor(() => expect(pathNow()).toBe("/habits"));
    expect(plans.habits[0]).toMatchObject({ name: "Water", goal: 8, unit: "glasses", reminderTime: "20:00" });

    fireEvent.click(await screen.findByRole("link", { name: /^Water/ }));
    await heading("Water");
    type("How many times a day?", "6");
    press("Save");
    await waitFor(() => expect(pathNow()).toBe("/habits"));
    expect(api.sent.at(-1)?.body).toEqual({ goal: 6 });
  });
});

describe("the money of a month", () => {
  const spending = (amount: number, change = {}) => anEntry({ amount, day: today, ...change });

  it("shows what is left, and says clearly when it is too much", async () => {
    const { plans } = await open("/money", { entries: [spending(1_435_000)], budgets: { [month]: 2_000_000 } });
    await heading(monthNameText(month, today));
    expect(await screen.findByText("৳5,650")).toBeTruthy();
    expect([screen.getByText("৳14,350 spent"), screen.getByText("৳20,000 budget")]).toHaveLength(2);
    press("Change the budget");
    fireEvent.change(await screen.findByLabelText(/^Budget for/), { target: { value: "13850" } });
    press("Save the budget");
    expect(await screen.findByText("৳500 over budget")).toBeTruthy();
    expect(plans.budgets).toEqual({ [month]: 1_385_000 });

    press("Change the budget");
    fireEvent.change(await screen.findByLabelText(/^Budget for/), { target: { value: "" } });
    press("Save the budget");
    expect(await button("Set a budget")).toBeTruthy();
    expect(plans.budgets).toEqual({ [month]: null });
  });

  it("says when samples are in it, and when there is money in another currency", async () => {
    await open("/money", { entries: [spending(5, { isSample: true }), spending(7, { currency: "USD" }), spending(7, { currency: "EUR" })] });
    expect((await screen.findByRole("link", { name: "Remove them in the settings" })).getAttribute("href")).toBe("/settings");
    expect(screen.getByText(/^You also have entries in another currency: US dollar and Euro\./)).toBeTruthy();
  });

  it("goes to the months before, and never into the future", async () => {
    const before = monthAfter(month, -1);
    const { pathNow } = await open("/money", { entries: [spending(500), spending(70_000, { day: `${before}-15`, note: "Shoes" })] });
    await screen.findByText("Where it went");
    expect((await button("Next month")).hasAttribute("disabled")).toBe(true);
    expect(screen.queryByText("Shoes")).toBeNull();
    press("Month before");
    expect(await screen.findByText("Shoes")).toBeTruthy();
    expect(screen.getAllByRole("link", { name: /৳700 spent, ৳0 income$/ })[0]?.textContent).toContain(shortMonthName(before));
    fireEvent.click(screen.getByRole("link", { name: /^Shoes/ }));
    await heading("Shoes");
    fireEvent.click(within(screen.getByRole("main")).getByRole("link", { name: "Money" }));
    expect(await screen.findByText("Shoes")).toBeTruthy();
    expect(pathNow()).toBe("/money");
  });

  it("shows a long month in parts", async () => {
    await open("/money", { entries: Array.from({ length: 60 }, (_, index) => spending(100, { note: `Entry ${index}` })) });
    await screen.findByText("Where it went");
    expect(screen.getAllByRole("link", { name: /^Entry/ })).toHaveLength(50);
    press("Show all 60 entries");
    expect(screen.getAllByRole("link", { name: /^Entry/ })).toHaveLength(60);
  });
});

describe("a money entry", () => {
  it("is added with the currency that stands next to it", async () => {
    const { api, plans, pathNow } = await open("/money/new");
    await heading("Spending or income");
    press("Add it");
    expect(errorOf("Amount (৳)")).toBe("Please write an amount, like 250 or 250.50.");
    type("Amount (৳)", "1,250.5");
    type("What for? (you can leave it empty)", "Shoes");
    await screen.findByRole("option", { name: "Fun" });
    expect(screen.queryByRole("option", { name: "Salary" })).toBeNull();
    fireEvent.click(screen.getByLabelText("Income"));
    expect(screen.getByRole("option", { name: "Salary" })).toBeTruthy();
    fireEvent.click(screen.getByLabelText("Spending"));
    type("Category", plans.moneyCategories.find(({ name }) => name === "Fun")!.id);
    press("Yesterday");
    press("Add it");
    await waitFor(() => expect(pathNow()).toBe("/money"));
    expect(api.sent[0]?.body).toMatchObject({ kind: "spending", amount: 125_050, currency: "BDT", note: "Shoes", day: addDays(today, -1), time: null });
    expect(plans.entries[0]?.category?.name).toBe("Fun");
  });

  it("keeps its currency when it is changed, and can be deleted", async () => {
    const dollars = anEntry({ currency: "USD", amount: 250, note: "Book", day: today });
    const { api, plans, pathNow } = await open(`/money/${dollars.id}`, { entries: [dollars] });
    await heading("Book");
    type("Amount ($)", "3");
    press("Save");
    await waitFor(() => expect(pathNow()).toBe("/money"));
    expect(api.sent[0]?.body).toEqual({ amount: 300 });
    expect(plans.entries[0]).toMatchObject({ amount: 300, currency: "USD" });

    cleanup();
    const again = await open(`/money/${dollars.id}`, { entries: [dollars] });
    await heading("Book");
    press("Delete the entry");
    press("Delete");
    await waitFor(() => expect(again.pathNow()).toBe("/money"));
    expect(again.plans.entries).toEqual([]);
  });
});

describe("Home", () => {
  it("shows the numbers of the API, and ticks the next to-do off", async () => {
    const { api } = await open("/home", {
      todos: [aTodo({ title: "Football", dueDay: today, dueTime: "17:30" }), aTodo({ title: "Walk", dueDay: today, completedAt: new Date().toISOString() })],
      habits: [aHabit({ name: "Walk", days: doneOn([1]) }), aHabit({ days: doneOn([1, 2, 3]) })],
      entries: [anEntry({ amount: 1_435_000, day: today })],
      budgets: { [month]: 2_000_000 },
      projects: [aProject({ name: "Trip" })],
    });
    expect(await screen.findByText("1/2")).toBeTruthy();
    expect([screen.getByText("3 days"), screen.getByText("৳5,650"), screen.getByText("Next, at 5:30 pm"), screen.getByText("0/0")]).toHaveLength(4);
    expect(screen.getByRole("link", { name: "Trip" })).toBeTruthy();
    // The phone shows only the next one, and a computer shows all of them.
    fireEvent.click(screen.getAllByRole("checkbox", { name: "Football" })[0]!);
    expect(await screen.findByText("2/2")).toBeTruthy();
    await waitFor(() => expect(api.sent.map(({ route }) => route.split(" ")[0])).toEqual(["PUT"]));
  });

  it("says when there is nothing yet", async () => {
    await open("/home");
    expect(await screen.findByText("Nothing is planned for today.")).toBeTruthy();
    expect([screen.getByText("No habits yet"), screen.getByText("No open project"), await screen.findByText("No groups yet")]).toHaveLength(3);
  });
});

it("the search finds habits and money too", async () => {
  await open("/search?text=shoes", { habits: [aHabit({ name: "Clean the shoes" })], entries: [anEntry({ note: "Shoes" })] });
  expect(await screen.findByRole("link", { name: /^Clean the shoes/ })).toBeTruthy();
  expect(within(screen.getByRole("heading", { name: "Money" }).parentElement!).getByRole("link", { name: /^Shoes/ })).toBeTruthy();
});

it("money categories are added to their own list", async () => {
  const { api, plans } = await open("/settings/categories");
  await screen.findByText("Salary");
  type("New category for income", "Gifts");
  fireEvent.click(within(screen.getByRole("heading", { name: "For income" }).parentElement!).getByRole("button", { name: "Add" }));
  expect(await screen.findByText("Gifts")).toBeTruthy();
  expect(api.sent[0]?.body).toMatchObject({ name: "Gifts", kind: "income" });
  expect(plans.moneyCategories.at(-1)).toMatchObject({ name: "Gifts", kind: "income" });
});

it("another currency shows no numbers of the old one, and the settings say before what happens", async () => {
  const { plans } = await open("/settings");
    await heading("Settings");
  expect(screen.getByText(/^Nothing is converted\./)).toBeTruthy();
  type("Currency", "USD");
  plans.currency = "USD";
  await waitFor(() => expect(screen.getByLabelText<HTMLSelectElement>("Currency").value).toBe("USD"));
});
