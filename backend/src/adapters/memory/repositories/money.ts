import type { Currency } from "@life-pulse/shared";
import type { EntryWithCategory, MoneyRepository, StoredEntry } from "../../../ports/money-repository.ts";
import { addNew, changedRows, type RunStep, type Store } from "../store.ts";

export function createMemoryMoneyRepository(run: RunStep): MoneyRepository {
  const list = (store: Store, ownerId: string, isWanted: (entry: StoredEntry) => boolean = () => true) =>
    [...store.entries.values()].filter((entry) => entry.ownerId === ownerId && isWanted(entry)).map((entry) => withCategory(store, entry));
  const keyOf = (ownerId: string, currency: Currency, month: string) => `${ownerId} ${currency} ${month}`;

  return {
    add: (added) => run(({ entries }) => addNew(entries, added)),

    find: (ownerId, id) => run((store) => list(store, ownerId, (entry) => entry.id === id)[0] ?? null),
    listAll: (ownerId) => run((store) => list(store, ownerId)),
    listChanged: (ownerId, changed) => run((store) => changedRows(store, "entries", ownerId, changed)),
    listChangedBudgets: (ownerId, changed) => run((store) => changedRows(store, "budgets", ownerId, changed)),
    listOfDays: (ownerId, from, to, currency) =>
      run((store) => list(store, ownerId, (entry) => entry.day >= from && entry.day <= to && (!currency || entry.currency === currency))),
    search: (ownerId, text, limit) =>
      run((store) =>
        list(store, ownerId)
          .filter(({ note, category }) => [note, category?.name ?? ""].some((one) => one.toLowerCase().includes(text.toLowerCase())))
          .sort((a, b) => (a.day === b.day ? b.createdAt.getTime() - a.createdAt.getTime() : a.day < b.day ? 1 : -1))
          .slice(0, limit),
      ),
    count: (ownerId) => run((store) => list(store, ownerId).length),

    sumsOfMonths: (ownerId, currency, first, last) =>
      run((store) => {
        const months = new Map<string, { month: string; spent: number; income: number }>();
        for (const { day, kind, amount } of list(store, ownerId, (entry) => entry.currency === currency)) {
          const month = day.slice(0, 7);
          if (month < first || month > last) continue;
          const sums = months.get(month) ?? { month, spent: 0, income: 0 };
          sums[kind === "income" ? "income" : "spent"] += amount;
          months.set(month, sums);
        }
        return [...months.values()].sort((a, b) => (a.month < b.month ? -1 : 1));
      }),
    spentByCategory: (ownerId, currency, month) =>
      run((store) => {
        const isWanted = (entry: StoredEntry) => entry.currency === currency && entry.kind === "spending" && entry.day.startsWith(month);
        const sums = new Map<string | null, { category: EntryWithCategory["category"]; spent: number }>();
        for (const { category, amount } of list(store, ownerId, isWanted)) {
          const sum = sums.get(category?.id ?? null) ?? { category, spent: 0 };
          sum.spent += amount;
          sums.set(category?.id ?? null, sum);
        }
        return [...sums.values()].sort((a, b) => b.spent - a.spent || ((a.category?.name ?? "") < (b.category?.name ?? "") ? -1 : 1));
      }),
    currencies: (ownerId) => run((store) => [...new Set(list(store, ownerId).map(({ currency }) => currency))].sort()),

    change: (ownerId, id, change) =>
      run(({ entries }) => {
        const entry = entries.get(id);
        if (entry?.ownerId !== ownerId) return false;
        entries.set(id, { ...entry, ...change });
        return true;
      }),
    remove: (ownerId, id) => run(({ entries }) => entries.get(id)?.ownerId === ownerId && entries.delete(id)),

    setBudget: (budget) =>
      run(({ budgets }) => {
        budgets.set(keyOf(budget.ownerId, budget.currency, budget.month), { ...budget });
      }),
    findBudget: (ownerId, currency, month) =>
      run(({ budgets }) => {
        const until = [...budgets.values()].filter((one) => one.ownerId === ownerId && one.currency === currency && one.month <= month);
        const newest = until.sort((a, b) => (a.month < b.month ? 1 : -1))[0];
        return newest ? { ...newest } : null;
      }),
    listBudgets: (ownerId) =>
      run(({ budgets }) => {
        const own = [...budgets.values()].filter((one) => one.ownerId === ownerId);
        return structuredClone(own.sort((a, b) => (a.currency + a.month < b.currency + b.month ? -1 : 1)));
      }),

    countSamples: (ownerId) =>
      run((store) => {
        const samples = list(store, ownerId, ({ isSample }) => isSample);
        return { all: samples.length, changed: samples.filter(({ changedAt }) => changedAt !== null).length };
      }),
    removeSamples: (ownerId) =>
      run(({ entries, budgets }) => {
        for (const table of [entries, budgets]) {
          for (const [key, row] of table) if (row.ownerId === ownerId && row.isSample) table.delete(key);
        }
      }),
  };
}

function withCategory(store: Store, entry: StoredEntry): EntryWithCategory {
  const category = store.categories.get(entry.categoryId ?? "");
  return structuredClone({ ...entry, category: category ? { id: category.id, name: category.name } : null });
}
