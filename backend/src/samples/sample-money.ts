import { randomUUID } from "node:crypto";
import { timeIn, dayIn, monthAfter, monthOf, type Currency, type Day, type EntryKind } from "@life-pulse/shared";
import type { StoredCategory } from "../ports/category-repository.ts";
import type { StoredBudget, StoredEntry } from "../ports/money-repository.ts";
import type { User } from "../ports/user-repository.ts";

interface Sample {
  note: string;
  /** In whole taka. */
  taka: number;
  category: string;
  kind?: EntryKind;
  /** The day of the month. */
  date: number;
  time?: string;
}

/** What Nadia has spent today. */
const today: Omit<Sample, "date">[] = [
  { note: "Groceries", taka: 180, category: "Food", time: "16:00" },
  { note: "Lunch", taka: 180, category: "Food", time: "13:15" },
  { note: "Bus fare", taka: 60, category: "Transport", time: "09:10" },
];
/** Like in real life, each one comes on its day. On the 2nd of a month there are only two. */
const thisMonth: Sample[] = [
  { note: "Salary", taka: 52_000, category: "Salary", kind: "income", date: 1 },
  { note: "Rent share", taka: 4500, category: "Rent", date: 2 },
  { note: "Weekly shopping", taka: 1650, category: "Food", date: 4 },
  { note: "Internet", taka: 800, category: "Phone and internet", date: 6 },
  { note: "Bus card", taka: 360, category: "Transport", date: 7 },
  { note: "Cinema with Tisha", taka: 900, category: "Fun", date: 10 },
  { note: "Weekly shopping", taka: 1480, category: "Food", date: 13 },
  { note: "Phone", taka: 400, category: "Phone and internet", date: 15 },
  { note: "Train ticket", taka: 780, category: "Transport", date: 17 },
  { note: "Dinner with the family", taka: 1250, category: "Food", date: 19 },
  { note: "New book", taka: 700, category: "Fun", date: 21 },
  { note: "Taxi to the airport", taka: 650, category: "Transport", date: 24 },
  { note: "Tea and snacks", taka: 460, category: "Food", date: 26 },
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
  { note: "Salary", taka: 52_000, category: "Salary", kind: "income", date: 1 },
  { note: "Rent share", taka: 4500, category: "Rent", date: 2 },
  { note: "Internet and phone", taka: 1200, category: "Phone and internet", date: 6 },
  { note: "Shopping", taka: shopping, category: "Food", date: 11 },
  { note: "Going out", taka: fun, category: "Fun", date: 17 },
  { note: "Bus and train", taka: extra, category: "Transport", date: 22 },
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

  const toEntry = ({ note, taka, category, kind = "spending", time = undefined }: Omit<Sample, "date">, on: Day, place: number): StoredEntry => ({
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
    changedAt: null, fieldTimes: {},
  });
  const on = (inMonth: string, { date }: Sample): Day => `${inMonth}-${String(date).padStart(2, "0")}`;

  const entries = [
    ...today.map((sample) => ({ sample, on: day })),
    ...thisMonth.map((sample) => ({ sample, on: on(month, sample) })).filter((one) => one.on <= day),
    ...monthsBefore.flatMap((numbers, index) => olderMonth(numbers).map((sample) => ({ sample, on: on(monthAfter(month, -1 - index), sample) }))),
  ];
  return {
    entries: entries.map(({ sample, on }, place) => toEntry(sample, on, place)),
    budget: { ownerId, currency, month: monthAfter(month, -monthsBefore.length), amount: inSmallest(budget), isSample: true, changedAt: null },
  };
}
