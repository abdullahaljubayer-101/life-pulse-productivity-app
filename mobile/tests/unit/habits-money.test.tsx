import { addDays, dayIn, longDayText, monthAfter, monthNameText, monthOf, type Habit } from "@life-pulse/shared";
import { act, fireEvent, screen, waitFor } from "@testing-library/react-native";
import { Platform } from "react-native";
import { aHabit, anEntry, aProject, aTodo, type fakePlans } from "../../../shared/tests/fake-plans.ts";
import { fakeApi, held, openApp, refused, tisha } from "./open-app.ts";

jest.mock("expo/build/environment/ExpoGo", () => ({ isRunningInExpoGo: () => false }));
jest.mock("@livekit/react-native", () => ({ registerGlobals: jest.fn() }));

const today = dayIn("Asia/Dhaka", new Date());
const month = monthOf(today);

async function open(path: string, given: Partial<ReturnType<typeof fakePlans>> = {}) {
  const api = fakeApi(tisha);
  Object.assign(api.plans, given);
  await openApp(path);
  return api;
}
/** Done on each of these days, counted back from today. */
const doneOn = (daysAgo: number[]): Habit["days"] => daysAgo.map((ago) => ({ day: addDays(today, -ago), count: 1, goal: 1, isEarlier: false }));
const countOn = (habit: Habit) => habit.days.find(({ day }) => day === today)?.count;
const heading = (name: string) => screen.findByRole("header", { name });
const button = (name: string | RegExp) => screen.findByRole("button", { name });
const press = async (name: string | RegExp) => fireEvent.press(await button(name));
const follow = async (name: string | RegExp) => fireEvent.press(await screen.findByRole("link", { name }));
const choose = (name: string) => fireEvent.press(screen.getByRole("radio", { name }));
const type = (label: string | RegExp, text: string) => fireEvent.changeText(screen.getByLabelText(label), text);

describe(`the habits on ${Platform.OS}`, () => {
  it("are ticked off at once, and go back when it could not be saved", async () => {
    const read = aHabit({ days: doneOn([1, 2, 3]) });
    const api = await open("/habits", { habits: [read, aHabit({ name: "Walk" })] });
    const answers = held();
    api.routes[`PUT /habits/${read.id}/days/${today}`] = answers.answer;
    expect(await screen.findByText("3 days in a row")).toBeTruthy();
    await press("Mark done, Read 20 minutes");
    expect(await button("Done today, Read 20 minutes")).toBeTruthy();
    expect(screen.getByText("4 days in a row")).toBeTruthy();

    await waitFor(() => expect(answers.waiting).toHaveLength(1));
    await act(() => answers.waiting[0]!.go(refused(503, "unavailable", "The database is not ready.")));
    expect(await button("Mark done, Read 20 minutes")).toBeTruthy();
    expect(await screen.findByText("The database is not ready.")).toBeTruthy();
    expect(countOn(api.plans.habits[0]!)).toBeUndefined();
  });

  it("count five fast taps as five, each with its own id, also when the answers come late", async () => {
    const water = aHabit({ name: "Water", goal: 8, unit: "glasses" });
    const { sent, plans } = await open("/habits", { habits: [water] });
    const add = await button("Add one, Water");
    for (let taps = 0; taps < 5; taps += 1) await fireEvent.press(add);
    expect(await screen.findByText("5 of 8 glasses today")).toBeTruthy();
    await waitFor(() => expect(countOn(plans.habits[0]!)).toBe(5));
    expect(screen.getByText("5 of 8 glasses today")).toBeTruthy();
    const taps = sent.filter(({ route }) => route.endsWith("/taps")).map(({ body }) => body as { tapId: string; add: number });
    expect(taps.map((tap) => tap.add)).toEqual([1, 1, 1, 1, 1]);
    expect(new Set(taps.map(({ tapId }) => tapId)).size).toBe(5);
  });

  it("have a page to correct the last days, to stop and to start again", async () => {
    const { plans } = await open("/habits", { habits: [aHabit({ days: doneOn([0, 1]), longestStreak: 2 })] });
    await follow(/^Read 20 minutes/);
    await heading("Read 20 minutes");
    await fireEvent.press(await screen.findByRole("checkbox", { name: "Yesterday" }));
    expect(await screen.findByText("1 day in a row")).toBeTruthy();
    await press("Stop the habit");
    expect(await screen.findByText(/^This habit is stopped/)).toBeTruthy();
    expect(screen.queryByRole("checkbox")).toBeNull();
    expect(plans.habits[0]?.stoppedAt).not.toBeNull();
    await press("Start the habit again");
    expect(await button("Stop the habit")).toBeTruthy();

    await press("Delete the habit");
    expect(screen.getByText(/To keep them, stop the habit instead/)).toBeTruthy();
    await press("Delete");
    await heading("Habits");
    expect(await screen.findByText("No habits yet")).toBeTruthy();
  });

  it("are added with a form that says what is wrong, and changed without taking back other changes", async () => {
    const { sent, plans } = await open("/habits");
    await follow("Add a habit");
    await heading("New habit");
    await choose("Many times a day");
    await type("How many times a day?", "eight");
    await press("Add the habit");
    expect(await screen.findByText("Please write a name.")).toBeTruthy();
    expect(screen.getByText("Please use a whole number from 1 to 999.")).toBeTruthy();
    await type("What do you want to do every day?", "Water");
    await type("How many times a day?", "8");
    await type("What do you count?", "glasses");
    await press("Reminder, No reminder");
    for (const choice of ["pm", "8 pm"]) await choose(choice);
    await press("Use this time");
    await press("Add the habit");
    await heading("Habits");
    expect(plans.habits[0]).toMatchObject({ name: "Water", goal: 8, unit: "glasses", reminderTime: "20:00" });

    await follow(/^Water/);
    await heading("Water");
    await type("How many times a day?", "6");
    await press("Save");
    await heading("Habits");
    expect(sent.filter(({ route }) => route.startsWith("PATCH")).map(({ body }) => body)).toEqual([{ goal: 6 }]);
  });
});

describe(`the money of a month on ${Platform.OS}`, () => {
  const spending = (amount: number, change = {}) => anEntry({ amount, day: today, ...change });

  it("shows what is left, and says clearly when it is too much", async () => {
    const { plans } = await open("/money", { entries: [spending(1_435_000)], budgets: { [month]: 2_000_000 } });
    await heading(monthNameText(month, today));
    expect(await screen.findByText("৳5,650")).toBeTruthy();
    expect([screen.getByText("৳14,350 spent"), screen.getByText("৳20,000 budget")]).toHaveLength(2);
    await press("Change the budget");
    await type(/^Budget for/, "13850");
    await press("Save the budget");
    expect(await screen.findByText("৳500 over budget")).toBeTruthy();
    expect(plans.budgets).toEqual({ [month]: 1_385_000 });

    await press("Change the budget");
    await type(/^Budget for/, "");
    await press("Save the budget");
    expect(await button("Set a budget")).toBeTruthy();
    expect(plans.budgets).toEqual({ [month]: null });
  });

  it("says when samples are in it, and when there is money in another currency", async () => {
    await open("/money", { entries: [spending(5, { isSample: true }), spending(7, { currency: "USD" }), spending(7, { currency: "EUR" })] });
    expect(await screen.findByText(/^You also have entries in another currency: US dollar and Euro\./)).toBeTruthy();
    await follow("Remove them in the settings");
    await heading("Settings");
  });

  it("goes to the months before and stays there after a look at an entry, and never goes into the future", async () => {
    const before = monthAfter(month, -1);
    await open("/money", { entries: [spending(500), spending(70_000, { day: `${before}-15`, note: "Shoes" })] });
    await screen.findByText("Where it went");
    expect(await button("Next month")).toBeDisabled();
    expect(screen.queryByText("Shoes")).toBeNull();
    await press(new RegExp(`^${monthNameText(before, today)}: ৳700 spent`));
    expect(await screen.findByText("Shoes")).toBeTruthy();
    await follow(/^Shoes/);
    await heading("Shoes");
    await press("Back");
    await heading(monthNameText(before, today));
    expect(await screen.findByText("Shoes")).toBeTruthy();
    await press("Next month");
    await heading(monthNameText(month, today));
  });

  it("shows a long month in parts", async () => {
    await open("/money", { entries: Array.from({ length: 60 }, (_, index) => spending(100, { note: `Entry ${index}` })) });
    await screen.findByText("Where it went");
    expect(screen.getAllByRole("link", { name: /^Entry/ })).toHaveLength(50);
    await press("Show all 60 entries");
    expect(screen.getAllByRole("link", { name: /^Entry/ })).toHaveLength(60);
  });
});

describe(`a money entry on ${Platform.OS}`, () => {
  it("is added with the currency that stands next to it, and never for tomorrow", async () => {
    const { sent, plans } = await open("/money");
    await follow("Add spending or income");
    await heading("Spending or income");
    await press("Add it");
    expect(await screen.findByText("Please write an amount, like 250 or 250.50.")).toBeTruthy();
    await type("Amount (৳)", "1,250.5");
    await type("What for? (you can leave it empty)", "Shoes");
    await press("Category, No category");
    expect(await screen.findByRole("radio", { name: "Fun" })).toBeTruthy();
    expect(screen.queryByRole("radio", { name: "Salary" })).toBeNull();
    await choose("Fun");
    await press(`Date, ${longDayText(today, today)}`);
    expect(await button("Next month")).toBeDisabled();
    expect(screen.queryByRole("button", { name: "No date" })).toBeNull();
    await choose("Yesterday");
    await press("Add it");
    const yesterday = addDays(today, -1);
    await waitFor(() => expect(plans.entries).toHaveLength(1));
    const added = sent.find(({ route }) => route === "POST /money/entries");
    expect(added?.body).toMatchObject({ kind: "spending", amount: 125_050, currency: "BDT", note: "Shoes", day: yesterday, time: null });
    expect(plans.entries[0]?.category?.name).toBe("Fun");
    await heading(monthNameText(monthOf(yesterday), today));
    expect(await screen.findByText("Shoes")).toBeTruthy();
  });

  it("for an earlier month shows that month afterwards", async () => {
    const before = monthAfter(month, -1);
    const old = anEntry({ day: `${before}-15`, note: "Rent" });
    const api = await open("/home");
    api.routes["POST /money/entries"] = () => {
      api.plans.entries.push(old);
      return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve(old) } as Response);
    };
    await fireEvent.press((await screen.findAllByLabelText("Add")).at(-1)!);
    await follow("Income or spending");
    await heading("Spending or income");
    await type("Amount (৳)", "180");
    await press("Add it");
    await heading(monthNameText(before, today));
    expect(await screen.findByText("Rent")).toBeTruthy();
    expect(screen).toHavePathname("/money");
  });

  it("keeps its currency when it is changed, and can be deleted", async () => {
    const dollars = anEntry({ currency: "USD", amount: 250, note: "Book", day: today });
    const { sent, plans } = await open(`/money/${dollars.id}`, { entries: [dollars] });
    await heading("Book");
    await type("Amount ($)", "3");
    await press("Save");
    await heading(monthNameText(month, today));
    expect(sent.filter(({ route }) => route.startsWith("PATCH")).map(({ body }) => body)).toEqual([{ amount: 300 }]);
    expect(plans.entries[0]).toMatchObject({ amount: 300, currency: "USD" });

    const again = await open(`/money/${dollars.id}`, { entries: [dollars] });
    await heading("Book");
    await press("Delete the entry");
    await press("Delete");
    await waitFor(() => expect(again.plans.entries).toEqual([]));
    await heading(monthNameText(month, today));
  });
});

describe(`Home on ${Platform.OS}`, () => {
  it("shows the numbers of the API, and ticks the next to-do off", async () => {
    const { sent } = await open("/home", {
      todos: [aTodo({ title: "Football", dueDay: today, dueTime: "17:30" }), aTodo({ title: "Walk", dueDay: today, completedAt: new Date().toISOString() })],
      habits: [aHabit({ name: "Walk", days: doneOn([1]) }), aHabit({ days: doneOn([1, 2, 3]) })],
      entries: [anEntry({ amount: 1_435_000, day: today })],
      budgets: { [month]: 2_000_000 },
      projects: [aProject({ name: "Trip" })],
    });
    expect(await screen.findByRole("link", { name: "To-dos today, 1/2" })).toBeTruthy();
    for (const name of ["Read 20 minutes, 3 days in a row", "Left to spend, ৳5,650, ৳14,350 spent", "Groups, Not built yet", "Trip, 0 of 0 done"]) {
      expect(screen.getByRole("link", { name })).toBeTruthy();
    }
    expect(screen.getByText("Next, at 5:30 pm")).toBeTruthy();
    await fireEvent.press(screen.getByRole("checkbox", { name: "Football" }));
    expect(await screen.findByText("2/2")).toBeTruthy();
    await waitFor(() => expect(sent.filter(({ route }) => !route.startsWith("GET"))).toHaveLength(1));
    // A moment later, there is no next one any more.
    await waitFor(() => expect(screen.queryByRole("checkbox")).toBeNull(), { timeout: 3000 });
    expect(screen.getByText("Everything is done for today.")).toBeTruthy();
  });

  it("says when there is nothing yet", async () => {
    await open("/home");
    expect(await screen.findByText("Nothing is planned for today.")).toBeTruthy();
    expect([screen.getByText("No habits yet"), screen.getByText("No open project"), screen.getByText("Not built yet")]).toHaveLength(3);
  });
});

it("the search finds habits and money too", async () => {
  await open("/search", { habits: [aHabit({ name: "Clean the shoes" })], entries: [anEntry({ note: "Shoes" })] });
  await heading("Search");
  await type("What are you looking for?", "shoes");
  expect(await screen.findByRole("link", { name: /^Clean the shoes/ })).toBeTruthy();
  expect(screen.getByRole("link", { name: /^Shoes, ৳180/ })).toBeTruthy();
});

it("money categories are added to their own list", async () => {
  const { sent, plans } = await open("/settings/categories");
  await screen.findByText("Salary");
  await type("New category for income", "Gifts");
  await press("Add a category for income");
  expect(await screen.findByText("Gifts")).toBeTruthy();
  expect(sent.find(({ route }) => route === "POST /categories")?.body).toMatchObject({ name: "Gifts", kind: "income" });
  expect(plans.moneyCategories.at(-1)).toMatchObject({ name: "Gifts", kind: "income" });
});

it("another currency shows no numbers of the old one, and the list says before what happens", async () => {
  const { plans } = await open("/money", { entries: [anEntry({ day: today, note: "Tea" })] });
  await screen.findByText("Tea");
  await fireEvent.press(screen.getAllByLabelText("Home").at(-1)!);
  await follow("Settings");
  await follow(/^Currency/);
  expect(await screen.findByText(/^Nothing is converted\./)).toBeTruthy();
  plans.currency = "USD";
  await choose("US dollar ($)");
  await heading("Settings");
  await press("Back");
  await fireEvent.press((await screen.findAllByLabelText("Money")).at(-1)!);
  expect(await screen.findByText(/^You also have entries in another currency: Bangladeshi taka/)).toBeTruthy();
  expect(screen.queryByText("Tea")).toBeNull();
});
