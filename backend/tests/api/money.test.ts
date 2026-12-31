import type { Server } from "node:http";
import type { INestApplication } from "@nestjs/common";
import {
  budgetSchema, categoriesSchema, entrySchema, moneyLeft, moneyMonthSchema, mostMoney, type Entry, type MoneyCategory, type MoneyMonth,
} from "@life-pulse/shared";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MemoryAuthProvider } from "../../src/adapters/memory/auth-provider.ts";
import { createMemoryDatabase } from "../../src/adapters/memory/database.ts";
import type { Database } from "../../src/ports/database.ts";
import { openPhone, refusalOf, type Device } from "../helpers/devices.ts";
import { aStoredEntry } from "../helpers/money.ts";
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

const lunch = { kind: "spending", amount: 18_050, currency: "BDT", day: today };
const add = async (device: Device, input: object = {}): Promise<Entry> => {
  const answer = await device.send("post", "/money/entries", { ...lunch, ...input });
  expect(answer.body).not.toHaveProperty("error");
  return entrySchema.parse(answer.body);
};
const change = async (device: Device, id: string, input: object) => entrySchema.parse((await device.send("patch", `/money/entries/${id}`, input)).body);
const month = async (device: Device, name = "2027-01"): Promise<MoneyMonth> => moneyMonthSchema.parse((await device.send("get", `/money/months/${name}`)).body);
const setBudget = async (device: Device, name: string, amount: number | null, currency = "BDT") =>
  budgetSchema.parse((await device.send("put", `/money/budgets/${name}`, { amount, currency })).body);
const moneyCategory = async (device: Device, name: string): Promise<MoneyCategory> =>
  categoriesSchema.parse((await device.send("get", "/categories")).body).money.find((one) => one.name === name)!;
const named = ({ id, name }: MoneyCategory) => ({ id, name });

describe("a money entry", () => {
  it("needs a kind, an amount with its currency and a day", async () => {
    const entry = await add(tisha);
    expect(entry).toMatchObject({ ...lunch, note: "", category: null, time: null, isSample: false });

    const food = await moneyCategory(tisha, "Food");
    const full = await add(tisha, { note: "Lunch", time: "13:15", categoryId: food.id });
    expect(full).toMatchObject({ note: "Lunch", time: "13:15", category: named(food) });
    expect(entrySchema.parse((await tisha.send("get", `/money/entries/${full.id}`)).body)).toEqual(full);
  });

  it("explains what is wrong", async () => {
    const wrong = { kind: "gift", amount: 0, currency: "XYZ", day: "2027-02-30", time: "24:00", note: "x".repeat(101), categoryId: "food" };
    const { code, fields } = refusalOf(await tisha.send("post", "/money/entries", wrong));
    expect(code).toBe("invalid_input");
    expect(Object.keys(fields).sort()).toEqual(["amount", "categoryId", "currency", "day", "kind", "note", "time"]);
    for (const amount of [-5, 1.5, "5", mostMoney + 1, null]) {
      expect(refusalOf(await tisha.send("post", "/money/entries", { ...lunch, amount })).fields).toHaveProperty("amount");
    }
    expect((await add(tisha, { amount: mostMoney })).amount).toBe(mostMoney);
    expect(refusalOf(await tisha.send("post", "/money/entries", { ...lunch, note: "a\u0000b" })).code).toBe("invalid_input");
  });

  it("cannot be in the future, in the time zone of the person", async () => {
    const tomorrow = { ...lunch, day: "2027-02-01" };
    expect(refusalOf(await tisha.send("post", "/money/entries", tomorrow)).fields).toEqual({ day: "Please choose today or an earlier day." });
    expect(refusalOf(await tisha.send("post", "/money/entries", { ...lunch, day: "1999-12-31" })).fields).toEqual({ day: "This is too long ago." });
    vi.setSystemTime(new Date("2027-01-31T18:00:00Z"));
    const { id } = await add(tisha, tomorrow);

    // In New York it is still the 31st. The entry keeps its day, and can be changed.
    await tisha.send("patch", "/me", { timeZone: "America/New_York" });
    expect((await tisha.send("post", "/money/entries", tomorrow)).status).toBe(400);
    expect(await change(tisha, id, { note: "Tea", day: "2027-02-01" })).toMatchObject({ note: "Tea", day: "2027-02-01" });
    expect((await tisha.send("patch", `/money/entries/${id}`, { day: "2027-02-02" })).status).toBe(400);
  });

  it("changes only the parts that are sent, and keeps its currency", async () => {
    const [food, salary] = [await moneyCategory(tisha, "Food"), await moneyCategory(tisha, "Salary")];
    const { id } = await add(tisha, { note: "Lunch", time: "13:15", categoryId: food.id });
    expect(await change(tisha, id, { amount: 1, currency: "USD" })).toMatchObject({ amount: 1, currency: "BDT", note: "Lunch", category: named(food) });
    // Income has other categories.
    expect(refusalOf(await tisha.send("patch", `/money/entries/${id}`, { kind: "income", categoryId: food.id })).fields).toHaveProperty("categoryId");
    expect(refusalOf(await tisha.send("patch", `/money/entries/${id}`, { categoryId: salary.id })).fields).toHaveProperty("categoryId");
    expect(await change(tisha, id, { kind: "income" })).toMatchObject({ kind: "income", category: null });
    expect(await change(tisha, id, { kind: "spending", categoryId: food.id })).toMatchObject({ kind: "spending", category: named(food) });
    expect(await change(tisha, id, { categoryId: null, time: null, note: "" })).toMatchObject({ category: null, time: null, note: "" });
  });

  it("takes only a category for money, and a to-do takes none of these", async () => {
    const { categories } = categoriesSchema.parse((await tisha.send("get", "/categories")).body);
    const food = await moneyCategory(tisha, "Food");
    expect(refusalOf(await tisha.send("post", "/money/entries", { ...lunch, categoryId: categories[0]!.id })).fields).toHaveProperty("categoryId");
    expect(refusalOf(await tisha.send("post", "/money/entries", { ...lunch, kind: "income", categoryId: food.id })).fields).toHaveProperty("categoryId");
    expect(refusalOf(await tisha.send("post", "/todos", { title: "x", categoryId: food.id })).fields).toHaveProperty("categoryId");
  });

  it("can be deleted once", async () => {
    const { id } = await add(tisha);
    expect((await tisha.send("delete", `/money/entries/${id}`)).status).toBe(204);
    expect((await tisha.send("delete", `/money/entries/${id}`)).status).toBe(404);
    expect((await month(tisha)).spent).toBe(0);
  });
});

describe("a month", () => {
  it("adds up its own entries, and shows half a year", async () => {
    const [food, rent] = [await moneyCategory(tisha, "Food"), await moneyCategory(tisha, "Rent")];
    await add(tisha, { amount: 10, categoryId: food.id, day: "2027-01-01" });
    await add(tisha, { amount: 20, categoryId: food.id });
    await add(tisha, { amount: 500, categoryId: rent.id });
    await add(tisha, { amount: 7000, kind: "income" });
    await add(tisha, { amount: 90_000, day: "2026-12-31" });
    await add(tisha, { amount: 1, day: "2026-08-01" });
    await add(tisha, { amount: 1, day: "2026-07-31" });
    const january = await month(tisha);
    expect(january).toMatchObject({ month: "2027-01", currency: "BDT", spent: 530, income: 7000, budget: null, otherCurrencies: [], hasSamples: false });
    expect(january.byCategory).toEqual([{ category: named(rent), spent: 500 }, { category: named(food), spent: 30 }]);
    expect(january.entries.map(({ amount }) => amount).sort((a, b) => a - b)).toEqual([10, 20, 500, 7000]);
    expect(january.months.map((one) => [one.month, one.spent, one.income])).toEqual([
      ["2026-08", 1, 0], ["2026-09", 0, 0], ["2026-10", 0, 0], ["2026-11", 0, 0], ["2026-12", 90_000, 0], ["2027-01", 530, 7000],
    ]);
    expect(await month(tisha, "2026-12")).toMatchObject({ spent: 90_000, income: 0 });
    for (const wrong of ["2027-13", "january", "2027-1"]) expect((await tisha.send("get", `/money/months/${wrong}`)).status).toBe(404);
  });

  it("adds up many entries with big amounts exactly", async () => {
    const owner = (await database.repositories.users.findBySubject((await auth.findLogin("tisha@example.com"))!.subject))!;
    await database.repositories.money.add(Array.from({ length: 5000 }, () => aStoredEntry(owner, { amount: mostMoney - 1, day: today })));
    expect((await month(tisha)).spent).toBe(5000 * (mostMoney - 1));
    expect(refusalOf(await tisha.send("post", "/money/entries", lunch))).toMatchObject({
      code: "not_allowed", message: "There is room for 5000 money entries. Please delete some old ones first.",
    });
  });

  it("never adds two currencies together. The old ones come back with their currency", async () => {
    await add(tisha, { amount: 100 });
    await setBudget(tisha, "2027-01", 5000);
    await tisha.send("patch", "/me", { currency: "USD" });
    expect(await month(tisha)).toMatchObject({ currency: "USD", spent: 0, budget: null, entries: [], otherCurrencies: ["BDT"] });
    await add(tisha, { amount: 3, currency: "USD" });
    // The form was open while the currency was changed on another device: the amount stays what the person has typed.
    await add(tisha, { amount: 7, currency: "BDT" });
    expect(await month(tisha)).toMatchObject({ currency: "USD", spent: 3, otherCurrencies: ["BDT"] });
    await tisha.send("patch", "/me", { currency: "BDT" });
    expect(await month(tisha)).toMatchObject({ currency: "BDT", spent: 107, budget: 5000, otherCurrencies: ["USD"] });
  });
});

describe("a budget", () => {
  it("counts from its month on, and leaves the earlier ones as they were", async () => {
    await setBudget(tisha, "2026-11", 1000);
    expect((await month(tisha, "2026-10")).budget).toBeNull();
    expect((await month(tisha)).budget).toBe(1000);
    expect(await setBudget(tisha, "2027-01", 2000)).toEqual({ month: "2027-01", amount: 2000, currency: "BDT" });
    expect([(await month(tisha, "2026-12")).budget, (await month(tisha)).budget]).toEqual([1000, 2000]);
    // An earlier month can still be changed. It counts until the next one.
    await setBudget(tisha, "2026-12", 1500);
    expect([(await month(tisha, "2026-11")).budget, (await month(tisha, "2026-12")).budget, (await month(tisha)).budget]).toEqual([1000, 1500, 2000]);
    await setBudget(tisha, "2027-01", null);
    expect([(await month(tisha, "2026-12")).budget, (await month(tisha)).budget]).toEqual([1500, null]);
  });

  it("begins with the new month at midnight of the person", async () => {
    expect(refusalOf(await tisha.send("put", "/money/budgets/2027-02", { amount: 1, currency: "BDT" })).fields).toEqual({
      month: "Please choose this month or an earlier one.",
    });
    vi.setSystemTime(new Date("2027-01-31T18:00:00Z"));
    await setBudget(tisha, "2027-02", 1);
    for (const wrong of ["1999-12", "2027-03"]) expect((await tisha.send("put", `/money/budgets/${wrong}`, { amount: 1, currency: "BDT" })).status).toBe(400);
    expect((await tisha.send("put", "/money/budgets/2027-13", { amount: 1, currency: "BDT" })).status).toBe(404);
    expect(refusalOf(await tisha.send("put", "/money/budgets/2027-01", { amount: 0, currency: "BDT" })).fields).toHaveProperty("amount");
  });

  it("minus the spending is what is left. Income does not raise it", async () => {
    await setBudget(tisha, "2027-01", 100_000);
    await add(tisha, { amount: 30_000 });
    await add(tisha, { amount: 900_000, kind: "income" });
    expect(moneyLeft(await month(tisha))).toEqual({ label: "Left to spend", text: "৳700", isOver: false });
    await add(tisha, { amount: 120_000 });
    expect(moneyLeft(await month(tisha))).toEqual({ label: "Too much spent", text: "৳500 over budget", isOver: true });
  });
});

describe("the money of other people", () => {
  it("cannot be seen, changed, deleted or used, and the answer tells nothing", async () => {
    const rafi = await signedIn(app, auth, "rafi", openPhone(app));
    await rafi.send("delete", "/me/sample-data");
    const secret = categoriesSchema.shape.categories.element.parse((await tisha.send("post", "/categories", { name: "Secret", kind: "spending" })).body);
    const entry = await add(tisha, { note: "Secret", categoryId: secret.id });
    await setBudget(tisha, "2027-01", 777);
    const before = await month(tisha);

    const tries = async (entryId: string, categoryId: string) => {
      const answers = [
        await rafi.send("get", `/money/entries/${entryId}`),
        await rafi.send("patch", `/money/entries/${entryId}`, { note: "Mine" }),
        await rafi.send("delete", `/money/entries/${entryId}`),
        await rafi.send("patch", `/categories/${categoryId}`, { name: "Mine" }),
        await rafi.send("delete", `/categories/${categoryId}`),
        await rafi.send("post", "/money/entries", { ...lunch, categoryId }),
      ];
      return answers.map((answer) => [answer.status, refusalOf(answer)]);
    };
    const real = await tries(entry.id, secret.id);
    expect(real.map(([status]) => status)).toEqual([404, 404, 404, 404, 404, 400]);
    expect(real).toEqual(await tries(nobodysId, nobodysId));

    await setBudget(rafi, "2027-01", 5);
    expect(await month(rafi)).toMatchObject({ spent: 0, budget: 5, byCategory: [], entries: [] });
    expect(JSON.stringify((await rafi.send("get", "/categories")).body)).not.toContain("Secret");
    expect(await month(tisha)).toEqual(before);
  });

  it("needs somebody who is signed in", async () => {
    const stranger = openPhone(app);
    expect((await stranger.send("get", "/money/months/2027-01")).status).toBe(401);
    expect((await stranger.send("post", "/money/entries", lunch)).status).toBe(401);
    expect((await stranger.send("put", "/money/budgets/2027-01", { amount: 1, currency: "BDT" })).status).toBe(401);
  });
});

describe("categories for money", () => {
  it("are in two lists of their own, with 30 for both together", async () => {
    const { categories, money } = categoriesSchema.parse((await tisha.send("get", "/categories")).body);
    expect(categories.map(({ name }) => name)).toEqual(["Health", "Home", "Study", "Work"]);
    expect(money.map(({ name, kind }) => `${name} ${kind}`)).toEqual([
      "Food spending", "Fun spending", "Phone and internet spending", "Rent spending", "Salary income", "Transport spending",
    ]);
    // The same name is fine for another kind.
    expect((await tisha.send("post", "/categories", { name: "Food", kind: "income" })).status).toBe(201);
    expect(refusalOf(await tisha.send("post", "/categories", { name: "food", kind: "spending" })).fields).toHaveProperty("name");
    for (let index = 0; index < 23; index += 1) expect((await tisha.send("post", "/categories", { name: `Own ${index}`, kind: "spending" })).status).toBe(201);
    expect(refusalOf(await tisha.send("post", "/categories", { name: "One more", kind: "income" })).message).toContain("There is room for 30 money categories.");
    expect((await tisha.send("post", "/categories", { name: "One more" })).status).toBe(201);
  });

  it("leave their entries when they go", async () => {
    const food = await moneyCategory(tisha, "Food");
    const entry = await add(tisha, { categoryId: food.id });
    expect((await tisha.send("delete", `/categories/${food.id}`)).status).toBe(204);
    const { entries, byCategory } = await month(tisha);
    expect(entries).toEqual([{ ...entry, category: null }]);
    expect(byCategory).toEqual([{ category: null, spent: entry.amount }]);
  });
});
