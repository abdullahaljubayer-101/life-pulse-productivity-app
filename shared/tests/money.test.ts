import { describe, expect, test } from "vitest";
import {
  amountInput, changeEntryForm, changedParts, checkInputs, currencyCodes, emptyEntryForm, emptyHabitForm, entriesByDay, entryAmount, entryDetail, entryFormOf, entryInputOf,
  entryTitle, firstEntries, habitFormOf, habitInputOf, isMonth, moneyLeft, moneyText, monthAfter, monthNameText, monthOf, mostMoney, newEntrySchema, newHabitSchema,
  moneyTexts, nextMonthOf, pictureOf, readAmount, setBudgetSchema, shareOf, shortAmount, shortMonthName, spentText,
} from "../src/index.ts";
import { aHabit, anEntry } from "./fake-plans.ts";

describe("an amount", () => {
  test.each([
    [1_435_000, "BDT", "৳14,350"],
    [6_050, "BDT", "৳60.50"],
    [5, "USD", "$0.05"],
    [0, "BDT", "৳0"],
    [-50_000, "BDT", "-৳500"],
    [100_000_000, "AED", "AED 1,000,000"],
    [12_300, "SGD", "S$123"],
    [mostMoney, "EUR", "€999,999,999.99"],
  ] as const)("%i in %s is shown as %s", (amount, currency, text) => {
    expect(moneyText(amount, currency)).toBe(text);
  });

  test.each([
    ["250", 25_000],
    [" 1,250.50 ", 125_050],
    ["1250.5", 125_050],
    ["12,5", 1_250],
    ["1,25,000", 12_500_000],
    ["1,250", 125_000],
    ["0.07", 7],
    ["১২৫০.৫০", 125_050],
    ["999999999.99", mostMoney],
    // Written with the numbers of a computer, 1.1 * 100 is not 110, and 4.35 * 100 is not 435.
    ["1.1", 110],
    ["4.35", 435],
  ])("%s is read as %i", (text, amount) => {
    expect(readAmount(text)).toBe(amount);
  });

  test.each(["", "abc", "-5", "1.234", "1,2345", "1.250,50", "5.", ".5", "1e3", "12 50", "99999999999999999999"])("%j is no amount", (text) => {
    expect(readAmount(text)).toBeNull();
  });

  test("comes back the same after it was shown in an input", () => {
    for (const amount of [1, 10, 99, 100, 101, 12_345, mostMoney]) expect(readAmount(amountInput(amount))).toBe(amount);
  });

  test("looks right in every currency", () => {
    for (const currency of currencyCodes) expect(moneyText(123_456, currency)).toMatch(/^\D+1,234\.56$/);
  });
});

test("months go over the end of a year", () => {
  expect([monthAfter("2026-12"), monthAfter("2027-01", -1), monthAfter("2026-12", -12)]).toEqual(["2027-01", "2026-12", "2025-12"]);
  expect([monthOf("2026-12-31"), shortMonthName("2026-12")]).toEqual(["2026-12", "Dec"]);
  expect([monthNameText("2026-12", "2026-12-31"), monthNameText("2026-12", "2027-01-01")]).toEqual(["December", "December 2026"]);
  expect(["2026-12", "2026-13", "2026-00", "2026-1", "12-2026", "2026-12-01"].map(isMonth)).toEqual([true, false, false, false, false, false]);
});

test("what is left says clearly when it is too much", () => {
  const month = { currency: "BDT" as const, budget: 2_000_000 };
  expect(moneyLeft({ ...month, spent: 1_435_000 })).toEqual({ label: "Left to spend", text: "৳5,650", isOver: false });
  expect(moneyLeft({ ...month, spent: 2_000_000 })).toEqual({ label: "Left to spend", text: "৳0", isOver: false });
  expect(moneyLeft({ ...month, spent: 2_050_000 })).toEqual({ label: "Too much spent", text: "৳500 over budget", isOver: true });
  expect(moneyLeft({ ...month, spent: 1_435_000, budget: null })).toEqual({ label: "Spent", text: "৳14,350", isOver: false });
  expect(spentText({ ...month, spent: 1_435_000 })).toBe("৳14,350 of ৳20,000 spent");
  expect([shareOf(1, 4), shareOf(5, 4), shareOf(0, 0)]).toEqual([0.25, 1, 0]);
});

test("entries are grouped by day, the newest first, and income is not spending", () => {
  const entries = [
    anEntry({ note: "Bus", time: "09:10", amount: 6_000 }), anEntry({ note: "Tea" }), anEntry({ note: "Lunch", time: "13:15" }),
    anEntry({ note: "Salary", kind: "income", amount: 3_200_000, day: "2026-12-01" }), anEntry({ note: "Rent", day: "2026-12-01", amount: 450_000 }),
  ];
  const days = entriesByDay(entries);
  expect(days.map(({ day, spent, entries }) => [day, spent, entries.map(({ note }) => note)])).toEqual([
    ["2026-12-31", 42_000, ["Lunch", "Bus", "Tea"]],
    ["2026-12-01", 450_000, expect.arrayContaining(["Salary", "Rent"])],
  ]);
  // A long month shows its first entries, and the sum of each day stays the one of the whole day.
  expect(firstEntries(days, 2).map(({ spent, entries }) => [spent, entries.length])).toEqual([[42_000, 2]]);
  expect(firstEntries(days, 4).map(({ entries }) => entries.length)).toEqual([3, 1]);
});

test("the texts of an entry leave out what the title says already", () => {
  const food = { id: "11111111-1111-4111-8111-111111111111", name: "Food" };
  const [groceries, plain] = [anEntry({ note: "Groceries", category: food, time: "16:00" }), anEntry({ category: food, kind: "income" })];
  expect([entryTitle(groceries), entryDetail(groceries), entryAmount(groceries)]).toEqual(["Groceries", "4:00 pm, Food", "৳180"]);
  expect([entryTitle(plain), entryDetail(plain, "2027-01-01"), entryAmount(plain)]).toEqual(["Food", "Yesterday", "+৳180"]);
  expect(entryTitle(anEntry())).toBe("Spending");
});

describe("the form for an entry", () => {
  const form = { ...emptyEntryForm("2026-12-31"), amount: "1,250.50", categoryId: "11111111-1111-4111-8111-111111111111" };

  test("gives a whole number of poisha, and explains what is no amount", () => {
    expect(newEntrySchema.parse(entryInputOf(form, "BDT"))).toEqual({
      kind: "spending", amount: 125_050, currency: "BDT", note: "", categoryId: form.categoryId, day: "2026-12-31", time: null,
    });
    const errors = (amount: string) => checkInputs(newEntrySchema, entryInputOf({ ...form, amount }, "BDT"));
    for (const amount of ["", "0", "abc"]) expect(errors(amount)).toEqual({ errors: { amount: "Please write an amount, like 250 or 250.50." } });
    expect(errors("1000000000")).toEqual({ errors: { amount: "Please use an amount below 1,000,000,000." } });
  });

  test("forgets the category when the kind changes, and is the same again after saving", () => {
    expect(changeEntryForm(form, { kind: "income" }).categoryId).toBe("");
    expect(changeEntryForm(form, { kind: "spending", note: "x" }).categoryId).toBe(form.categoryId);
    const entry = anEntry({ amount: 6_050, note: "Bus", time: "09:10" });
    const input = entryInputOf(entryFormOf(entry), entry.currency);
    expect(input).toMatchObject({ amount: 6_050, note: "Bus", time: "09:10" });
    expect(changedParts(input, { ...input, note: "Train" })).toEqual({ note: "Train" });
  });

  test("a budget is an amount or nothing, and no float is taken anywhere", () => {
    expect(setBudgetSchema.safeParse({ amount: null, currency: "BDT" }).success).toBe(true);
    for (const amount of [0, -5, 10.5, "100", mostMoney + 1]) expect(setBudgetSchema.safeParse({ amount, currency: "BDT" }).success).toBe(false);
    expect(setBudgetSchema.safeParse({ amount: 5, currency: "XXX" }).success).toBe(false);
  });
});

test("the form for a habit", () => {
  const water = aHabit({ name: "Drink", goal: 8, unit: "glasses", reminderTime: "20:00" });
  expect(habitInputOf(habitFormOf(water))).toEqual({ name: "Drink", goal: 8, unit: "glasses", reminderTime: "20:00" });
  expect(habitInputOf({ ...habitFormOf(water), often: "once", reminderTime: "" })).toEqual({ name: "Drink", goal: 1, unit: "", reminderTime: null });
  expect(checkInputs(newHabitSchema, habitInputOf({ ...emptyHabitForm, name: "x", often: "counted", goal: "two" }))).toEqual({
    errors: { goal: "Please use a whole number from 1 to 999." },
  });
});

test("short amounts fit below a bar", () => {
  const texts = [0, 49, 99_900, 99_950, 1_435_000, 9_996_000, 12_345_600, 99_949_900, 99_950_000, 125_000_000, 99_999_999_999, 500_000_000_000];
  expect(texts.map(shortAmount)).toEqual(["0", "0", "999", "1k", "14.4k", "100k", "123k", "999k", "1m", "1.3m", "1bn", "5bn"]);
});

test("the pictures of entries follow the first categories, and the texts name every other currency", () => {
  const pictures = [{ name: "Food" }, { name: "PHONE AND INTERNET" }, { name: "Own" }, null].map((one) =>
    pictureOf({ kind: "spending", category: one && { id: "1", ...one } }),
  );
  expect([...pictures, pictureOf({ kind: "income", category: null })]).toEqual(["food", "phone", "other", "other", "income"]);
  expect(moneyTexts.otherCurrencies(["USD"])).toContain("another currency: US dollar.");
  expect(moneyTexts.otherCurrencies(["USD", "EUR", "GBP"])).toContain("US dollar, Euro and British pound.");
  expect([nextMonthOf("2026-11", "2026-12"), nextMonthOf("2026-12", "2026-12")]).toEqual(["2026-12", null]);
});
