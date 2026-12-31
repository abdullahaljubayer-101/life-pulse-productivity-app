import { randomUUID } from "node:crypto";
import { timeIn, dayIn, monthAfter, monthOf, partsOfDay, type Currency, type Day, type EntryKind } from "@life-pulse/shared";
import type { StoredCategory } from "../ports/category-repository.ts";
import type { StoredBudget, StoredEntry } from "../ports/money-repository.ts";
import type { User } from "../ports/user-repository.ts";

interface Sample {
  note: string;
  /** In whole taka. */
  taka: number;
  category: string;
  kind?: EntryKind;
  /** Like 0.5 for the middle of the month, or of the part of it that is over. */
  at: number;
  time?: string;
}

/** What Nadia has spent today and in the days of this month. Together it is always 14,350 taka, on every day of a month. */
const today: Omit<Sample, "at">[] = [
  { note: "Groceries", taka: 180, category: "Food", time: "16:00" },
  { note: "Lunch", taka: 180, category: "Food", time: "13:15" },
  { note: "Bus fare", taka: 60, category: "Transport", time: "09:10" },
];
const thisMonth: Sample[] = [
  { note: "Salary", taka: 52_000, category: "Salary", kind: "income", at: 0 },
  { note: "Rent share", taka: 4500, category: "Rent", at: 0.05 },
  { note: "Weekly shopping", taka: 1650, category: "Food", at: 0.15 },
  { note: "Internet", taka: 800, category: "Phone and internet", at: 0.2 },
  { note: "Bus card", taka: 360, category: "Transport", at: 0.25 },
  { note: "Cinema with Tisha", taka: 900, category: "Fun", at: 0.35 },
  { note: "Weekly shopping", taka: 1480, category: "Food", at: 0.45 },
  { note: "Phone", taka: 400, category: "Phone and internet", at: 0.5 },
  { note: "Train ticket", taka: 780, category: "Transport", at: 0.6 },
  { note: "Dinner with the family", taka: 1250, category: "Food", at: 0.7 },
  { note: "New book", taka: 700, category: "Fun", at: 0.75 },
  { note: "Taxi to the airport", taka: 650, category: "Transport", at: 0.85 },
  { note: "Tea and snacks", taka: 460, category: "Food", at: 0.9 },
];

/** The months before, so the chart shows how they go up and down. */
const monthsBefore = [
  { shopping: 7450, fun: 2300, extra: 900 },
  { shopping: 6900, fun: 1500, extra: 2600 },
  { shopping: 6100, fun: 950, extra: 1100 },
  { shopping: 8200, fun: 3100, extra: 1700 },
  { shopping: 5900, fun: 1200, extra: 800 },
];
const olderMonth = ({ shopping, fun, extra }: (typeof monthsBefore)[number]): Sample[] => [
  { note: "Salary", taka: 52_000, category: "Salary", kind: "income", at: 0 },
  { note: "Rent share", taka: 4500, category: "Rent", at: 0.05 },
  { note: "Internet and phone", taka: 1200, category: "Phone and internet", at: 0.2 },
  { note: "Shopping", taka: shopping, category: "Food", at: 0.4 },
  { note: "Going out", taka: fun, category: "Fun", at: 0.6 },
  { note: "Bus and train", taka: extra, category: "Transport", at: 0.8 },
];

const budget = 20_000;

/** One dollar, euro or pound buys more than one taka. The numbers only have to look like a real month. */
const takaPerUnit = (currency: Currency) => (currency === "BDT" || currency === "INR" ? 1 : 20);

/** Half a year of spending and income in the currency of this person. Categories that are missing by now are left out. */
export function sampleMoney(owner: User, categories: StoredCategory[], now: Date): { entries: StoredEntry[]; budget: StoredBudget } {
  const { id: ownerId, currency, timeZone } = owner;
  const [day, clock] = [dayIn(timeZone, now), timeIn(timeZone, now)];
  const month = monthOf(day);
  const inSmallest = (taka: number) => (taka * 100) / takaPerUnit(currency);

  const toEntry = ({ note, taka, category, kind = "spending", time = undefined }: Omit<Sample, "at">, on: Day, place: number): StoredEntry => ({
    id: randomUUID(),
    ownerId,
    kind,
    amount: inSmallest(taka),
    currency,
    categoryId: categories.find((one) => one.kind === kind && one.name === category)?.id ?? null,
    note,
    day: on,
    // Nobody has paid for something at a time that is still to come.
    time: time !== undefined && time <= clock ? time : null,
    // The first one in the list is the newest one of its day.
    createdAt: new Date(now.getTime() - place),
    isSample: true,
    changedAt: null,
  });
  /** `at` between the first day and the last one. */
  const dayAt = (inMonth: string, lastDate: number, at: number): Day =>
    `${inMonth}-${String(1 + Math.floor(at * (lastDate - 1))).padStart(2, "0")}`;

  const entries = [
    ...today.map((sample) => ({ sample, on: day })),
    ...thisMonth.map((sample) => ({ sample, on: dayAt(month, partsOfDay(day).date, sample.at) })),
    ...monthsBefore.flatMap((numbers, index) =>
      olderMonth(numbers).map((sample) => ({ sample, on: dayAt(monthAfter(month, -1 - index), 28, sample.at) })),
    ),
  ];
  return {
    entries: entries.map(({ sample, on }, place) => toEntry(sample, on, place)),
    budget: { ownerId, currency, month: monthAfter(month, -monthsBefore.length), amount: inSmallest(budget), isSample: true },
  };
}
