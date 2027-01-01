import type { Currency, EntryKind, FieldTimes } from "@life-pulse/shared";
import type { Changed } from "./sync-repository.ts";
import type { SampleCount } from "./todo-repository.ts";

export interface StoredEntry {
  id: string;
  ownerId: string;
  kind: EntryKind;
  /** A whole number of the smallest unit, like poisha. */
  amount: number;
  currency: Currency;
  categoryId: string | null;
  note: string;
  /** Like "2026-12-31". */
  day: string;
  /** Like "17:30". */
  time: string | null;
  createdAt: Date;
  /** One of the examples that a new account starts with. */
  isSample: boolean;
  /** When the person has last changed it. */
  changedAt: Date | null;
  /** When each part was changed last, for a change that comes late from a phone. */
  fieldTimes: FieldTimes;
}

interface Named {
  id: string;
  name: string;
}
export type EntryWithCategory = StoredEntry & { category: Named | null };
export type EntryChange = Partial<Pick<StoredEntry, "kind" | "amount" | "categoryId" | "note" | "day" | "time" | "fieldTimes">> & { changedAt: Date };

/** Counts from its month on, until there is one for a later month. */
export interface StoredBudget {
  ownerId: string;
  currency: Currency;
  /** Like "2026-12". */
  month: string;
  /** `null` means that there is no budget from this month on. */
  amount: number | null;
  isSample: boolean;
  /** When the person has set it. */
  changedAt: Date | null;
}

interface Sums {
  spent: number;
  income: number;
}

/**
 * Every method takes the owner, and finds nothing of anybody else. Every sum takes a currency, so amounts of two
 * currencies can never be added together.
 */
export interface MoneyRepository {
  /** Leaves out an id that is there already, and is then `false`. */
  add(entries: StoredEntry[]): Promise<boolean>;
  find(ownerId: string, id: string): Promise<EntryWithCategory | null>;
  listAll(ownerId: string): Promise<EntryWithCategory[]>;
  listChanged(ownerId: string, changed: Changed): Promise<StoredEntry[]>;
  /** The ones from `from` to `to`, in one currency or in all of them. */
  listOfDays(ownerId: string, from: string, to: string, currency?: Currency): Promise<EntryWithCategory[]>;
  /** The ones with this text in their note or in the name of their category, the newest day first. */
  search(ownerId: string, text: string, limit: number): Promise<EntryWithCategory[]>;
  count(ownerId: string): Promise<number>;

  /** Each month from `first` to `last` that has entries. */
  sumsOfMonths(ownerId: string, currency: Currency, first: string, last: string): Promise<({ month: string } & Sums)[]>;
  /** The spending of one month, the biggest sum first. */
  spentByCategory(ownerId: string, currency: Currency, month: string): Promise<{ category: Named | null; spent: number }[]>;
  /** All currencies that this person has entries in, by their code. */
  currencies(ownerId: string): Promise<Currency[]>;

  change(ownerId: string, id: string, change: EntryChange): Promise<boolean>;
  remove(ownerId: string, id: string): Promise<boolean>;

  /** Takes the place of the one for the same month and currency. */
  setBudget(budget: StoredBudget): Promise<void>;
  /** The one that counts in this month: its own, or the last one before it. */
  findBudget(ownerId: string, currency: Currency, month: string): Promise<StoredBudget | null>;
  listBudgets(ownerId: string): Promise<StoredBudget[]>;
  listChangedBudgets(ownerId: string, changed: Changed): Promise<StoredBudget[]>;

  /** Only the entries. A budget is a number that stands next to them. */
  countSamples(ownerId: string): Promise<SampleCount>;
  /** The entries and the budget. */
  removeSamples(ownerId: string): Promise<void>;
}
