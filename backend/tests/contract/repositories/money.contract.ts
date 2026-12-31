import { mostMoney } from "@life-pulse/shared";
import { describe, expect, it } from "vitest";
import type { Database } from "../../../src/ports/database.ts";
import type { User } from "../../../src/ports/user-repository.ts";
import { aBudget, aStoredEntry } from "../../helpers/money.ts";
import { aPerson, minutesLater, noon } from "../../helpers/people.ts";
import { aCategory } from "../../helpers/todos.ts";

export function describeMoney(database: () => Database) {
  const repositories = () => database().repositories;
  const addPerson = async (): Promise<User> => {
    const user = aPerson();
    await repositories().users.create(user);
    return user;
  };
  const notes = (entries: { note: string }[]) => entries.map(({ note }) => note).sort();

  describe("money entries", () => {
    it("come back with everything, and amounts, days and times stay as they are", async () => {
      const tisha = await addPerson();
      const { categories, money } = repositories();
      const food = aCategory(tisha, "Food", "spending");
      await categories.add([food]);
      const full = aStoredEntry(tisha, {
        kind: "income", amount: mostMoney, currency: "EUR", categoryId: food.id, note: "Lunch", day: "2028-02-29", time: "00:05", isSample: true, changedAt: noon,
      });
      const small = aStoredEntry(tisha, { amount: 1 });
      await money.add([full, small]);
      expect(await money.find(tisha.id, full.id)).toEqual({ ...full, category: { id: food.id, name: "Food" } });
      expect(await money.find(tisha.id, small.id)).toEqual({ ...small, category: null });
      expect(await money.count(tisha.id)).toBe(2);

      expect(await categories.remove(tisha.id, food.id)).toBe(true);
      expect(await money.find(tisha.id, full.id)).toEqual({ ...full, categoryId: null, category: null });
    });

    it("are added up for each month, and never in two currencies together", async () => {
      const [tisha, rafi] = [await addPerson(), await addPerson()];
      const { money } = repositories();
      await money.add([
        aStoredEntry(tisha, { day: "2026-12-01", amount: 1 }),
        aStoredEntry(tisha, { day: "2026-12-31", amount: 20 }),
        aStoredEntry(tisha, { day: "2027-02-01", amount: 300 }),
        aStoredEntry(tisha, { day: "2027-02-28", amount: 4000, kind: "income" }),
        aStoredEntry(tisha, { day: "2026-11-30", amount: 50_000 }),
        aStoredEntry(tisha, { day: "2027-03-01", amount: 50_000 }),
        aStoredEntry(tisha, { day: "2026-12-31", amount: 7, currency: "USD" }),
        aStoredEntry(rafi, { day: "2026-12-31", amount: 9 }),
      ]);
      expect(await money.sumsOfMonths(tisha.id, "BDT", "2026-12", "2027-02")).toEqual([
        { month: "2026-12", spent: 21, income: 0 },
        { month: "2027-02", spent: 300, income: 4000 },
      ]);
      expect(await money.sumsOfMonths(tisha.id, "USD", "2026-12", "2027-02")).toEqual([{ month: "2026-12", spent: 7, income: 0 }]);
      expect(await money.sumsOfMonths(tisha.id, "EUR", "2026-12", "2027-02")).toEqual([]);
      expect(await money.currencies(tisha.id)).toEqual(["BDT", "USD"]);
    });

    it("add up exactly, also many of the biggest ones", async () => {
      const tisha = await addPerson();
      const { money } = repositories();
      await money.add(Array.from({ length: 5000 }, () => aStoredEntry(tisha, { amount: mostMoney })));
      const spent = 5000 * mostMoney;
      expect(Number.isSafeInteger(spent)).toBe(true);
      expect(await money.sumsOfMonths(tisha.id, "BDT", "2027-01", "2027-01")).toEqual([{ month: "2027-01", spent, income: 0 }]);
      expect(await money.spentByCategory(tisha.id, "BDT", "2027-01")).toEqual([{ category: null, spent }]);
    });

    it("show where the money of a month went", async () => {
      const tisha = await addPerson();
      const { categories, money } = repositories();
      const [food, rent, fun] = [aCategory(tisha, "Food", "spending"), aCategory(tisha, "Rent", "spending"), aCategory(tisha, "Fun", "spending")];
      await categories.add([food, rent, fun]);
      await money.add([
        aStoredEntry(tisha, { categoryId: food.id, amount: 30 }),
        aStoredEntry(tisha, { categoryId: food.id, amount: 40, day: "2027-01-31" }),
        aStoredEntry(tisha, { categoryId: rent.id, amount: 100 }),
        aStoredEntry(tisha, { categoryId: fun.id, amount: 5 }),
        aStoredEntry(tisha, { amount: 5 }),
        aStoredEntry(tisha, { categoryId: food.id, amount: 999, currency: "INR" }),
        aStoredEntry(tisha, { categoryId: food.id, amount: 999, kind: "income" }),
        aStoredEntry(tisha, { categoryId: food.id, amount: 999, day: "2027-02-01" }),
      ]);
      expect(await money.spentByCategory(tisha.id, "BDT", "2027-01")).toEqual([
        { category: { id: rent.id, name: "Rent" }, spent: 100 },
        { category: { id: food.id, name: "Food" }, spent: 70 },
        { category: null, spent: 5 },
        { category: { id: fun.id, name: "Fun" }, spent: 5 },
      ]);
    });

    it("are found by their days and by their words", async () => {
      const [tisha, rafi] = [await addPerson(), await addPerson()];
      const { categories, money } = repositories();
      const food = aCategory(tisha, "Food", "spending");
      await categories.add([food]);
      await money.add([
        aStoredEntry(tisha, { note: "Lunch", day: "2027-01-01" }),
        aStoredEntry(tisha, { note: "Dinner", day: "2027-01-31", categoryId: food.id }),
        aStoredEntry(tisha, { note: "In dollars", currency: "USD" }),
        aStoredEntry(tisha, { note: "Seafood, 5% off", createdAt: minutesLater(1) }),
        aStoredEntry(rafi, { note: "Food of Rafi" }),
      ]);
      expect(notes(await money.listOfDays(tisha.id, "2027-01-10", "2027-01-31"))).toEqual(["Dinner", "In dollars", "Seafood, 5% off"]);
      expect(notes(await money.listOfDays(tisha.id, "2027-01-01", "2027-01-31", "BDT"))).toEqual(["Dinner", "Lunch", "Seafood, 5% off"]);
      const found = async (text: string, limit = 20) => (await money.search(tisha.id, text, limit)).map(({ note }) => note);
      expect(await found("FOOD")).toEqual(["Dinner", "Seafood, 5% off"]);
      expect(await found("food", 1)).toEqual(["Dinner"]);
      expect(await found("5%")).toEqual(["Seafood, 5% off"]);
      expect(await found("%")).toEqual(["Seafood, 5% off"]);
    });

    it("are changed and removed only by their owner", async () => {
      const [tisha, rafi] = [await addPerson(), await addPerson()];
      const { categories, money } = repositories();
      const salary = aCategory(tisha, "Salary", "income");
      await categories.add([salary]);
      const entry = aStoredEntry(tisha, { time: "17:30" });
      await money.add([entry]);
      const change = { kind: "income", amount: 5, categoryId: salary.id, note: "x", day: "2027-01-09", time: null, changedAt: noon } as const;
      expect(await money.find(rafi.id, entry.id)).toBeNull();
      expect(await money.change(rafi.id, entry.id, change)).toBe(false);
      expect(await money.remove(rafi.id, entry.id)).toBe(false);
      expect([await money.listAll(rafi.id), await money.count(rafi.id), await money.currencies(rafi.id)]).toEqual([[], 0, []]);
      expect(await money.find(tisha.id, entry.id)).toMatchObject(entry);

      expect(await money.change(tisha.id, entry.id, change)).toBe(true);
      expect(await money.find(tisha.id, entry.id)).toEqual({ ...entry, ...change, category: { id: salary.id, name: "Salary" } });
      await money.change(tisha.id, entry.id, { changedAt: minutesLater(1) });
      expect(await money.find(tisha.id, entry.id)).toMatchObject({ amount: 5, changedAt: minutesLater(1) });
      expect(await money.remove(tisha.id, entry.id)).toBe(true);
      expect(await money.remove(tisha.id, entry.id)).toBe(false);
    });
  });

  describe("budgets", () => {
    it("count from their month on, until the next one", async () => {
      const [tisha, rafi] = [await addPerson(), await addPerson()];
      const { money } = repositories();
      const amountIn = async (month: string, person = tisha) => (await money.findBudget(person.id, "BDT", month))?.amount;
      await money.setBudget(aBudget(tisha, { month: "2026-11", amount: 100, isSample: true }));
      await money.setBudget(aBudget(tisha, { month: "2027-01", amount: mostMoney }));
      await money.setBudget(aBudget(tisha, { month: "2027-03", amount: null }));
      await money.setBudget(aBudget(tisha, { month: "2026-10", amount: 9, currency: "USD" }));
      const months = ["2026-10", "2026-11", "2026-12", "2027-01", "2027-02", "2027-03", "2028-01"];
      expect(await Promise.all(months.map((month) => amountIn(month)))).toEqual([undefined, 100, 100, mostMoney, mostMoney, null, null]);
      expect(await amountIn("2027-01", rafi)).toBeUndefined();

      await money.setBudget(aBudget(tisha, { month: "2026-11", amount: 200 }));
      expect(await money.listBudgets(tisha.id)).toEqual([
        aBudget(tisha, { month: "2026-11", amount: 200 }),
        aBudget(tisha, { month: "2027-01", amount: mostMoney }),
        aBudget(tisha, { month: "2027-03", amount: null }),
        aBudget(tisha, { month: "2026-10", amount: 9, currency: "USD" }),
      ]);
      expect(await money.listBudgets(rafi.id)).toEqual([]);
    });
  });

  describe("money samples", () => {
    it("are counted and removed on their own, and everything goes with its person", async () => {
      const [tisha, rafi] = [await addPerson(), await addPerson()];
      const { money, users } = repositories();
      await money.add([aStoredEntry(tisha, { note: "own" }), aStoredEntry(tisha, { isSample: true }), aStoredEntry(tisha, { isSample: true, changedAt: noon })]);
      await money.setBudget(aBudget(tisha, { month: "2026-12", isSample: true }));
      await money.setBudget(aBudget(tisha));
      await money.add([aStoredEntry(rafi, { isSample: true })]);
      await money.setBudget(aBudget(rafi, { isSample: true }));
      expect(await money.countSamples(tisha.id)).toEqual({ all: 2, changed: 1 });
      await money.removeSamples(tisha.id);
      expect(await money.countSamples(tisha.id)).toEqual({ all: 0, changed: 0 });
      expect(notes(await money.listAll(tisha.id))).toEqual(["own"]);
      expect(await money.listBudgets(tisha.id)).toEqual([aBudget(tisha)]);

      await users.remove(tisha.id);
      expect([await money.listAll(tisha.id), await money.listBudgets(tisha.id)]).toEqual([[], []]);
      expect([await money.count(rafi.id), (await money.listBudgets(rafi.id)).length]).toEqual([1, 1]);
    });
  });
}
