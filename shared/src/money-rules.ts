import { addMonths, dayText, monthNames, partsOfDay, timeText, type Day } from "./days.ts";
import { firstMoneyDay, type Entry, type EntryKind, type MoneyOverview, type Month } from "./money.ts";
import { currencies, type Currency } from "./preferences.ts";
import { refusedInput } from "./refused.ts";

// An amount is a whole number of the smallest unit. Nothing in here ever divides it into a number with a point, because
// computers round those.

/** Like "৳14,350" or "৳60.50". */
export function moneyText(amount: number, currency: Currency): string {
  const { sign } = currencies[currency];
  const units = Math.abs(amount);
  const small = units % 100;
  const whole = String((units - small) / 100).replace(/\B(?=(\d{3})+$)/g, ",");
  // A sign like "AED" needs a space, and one like "৳" or "S$" does not.
  const space = /[A-Z]$/.test(sign) ? " " : "";
  return `${amount < 0 ? "-" : ""}${sign}${space}${whole}${small === 0 ? "" : `.${String(small).padStart(2, "0")}`}`;
}

/** What stands in an input, like "60.50". */
export const amountInput = (amount: number): string => {
  const small = amount % 100;
  return `${(amount - small) / 100}${small === 0 ? "" : `.${String(small).padStart(2, "0")}`}`;
};

/** Phones in Bangladesh can type these. */
const banglaDigits = "০১২৩৪৫৬৭৮৯";

/**
 * Reads what somebody has typed: "1250", "1,250.50", "1,25,000" or "12,5" from a keyboard with a comma. `null` when it is
 * no amount, so nobody saves something else than what they meant.
 */
export function readAmount(text: string): number | null {
  const typed = text.trim().replace(/[০-৯]/g, (digit) => String(banglaDigits.indexOf(digit)));
  const plain = /^\d+(?:[.,](\d{1,2}))?$/;
  const grouped = /^\d{1,3}(?:,\d{2,3})*,\d{3}(?:\.(\d{1,2}))?$/;
  const small = (plain.exec(typed) ?? grouped.exec(typed) ?? [null])[1] ?? "";
  if (!plain.test(typed) && !grouped.test(typed)) return null;
  const whole = typed.slice(0, small ? -(small.length + 1) : undefined).replaceAll(",", "");
  const amount = Number(whole) * 100 + Number(small.padEnd(2, "0"));
  return Number.isSafeInteger(amount) ? amount : null;
}

export const monthOf = (day: Day): Month => day.slice(0, 7);
export const firstDayOf = (month: Month): Day => `${month}-01`;
export const monthAfter = (month: Month, count = 1): Month => monthOf(addMonths(firstDayOf(month), count));
/** Like "December", and with the year when it is another one than now. */
export function monthNameText(month: Month, today: Day): string {
  const { year, month: number } = partsOfDay(firstDayOf(month));
  const name = monthNames[number - 1]!;
  return year === partsOfDay(today).year ? name : `${name} ${year}`;
}
/** Like "December". */
export const monthName = (month: Month): string => monthNames[partsOfDay(firstDayOf(month)).month - 1]!;
/** Like "Dec", for below a chart. */
export const shortMonthName = (month: Month): string => monthName(month).slice(0, 3);

export interface MoneyLeft {
  label: string;
  /** Like "৳5,650" or "৳500 over budget". */
  text: string;
  isOver: boolean;
}

/** The big number of a month. Income stands next to it and does not raise it. */
export function moneyLeft({ spent, budget, currency }: Pick<MoneyOverview, "spent" | "budget" | "currency">): MoneyLeft {
  if (budget === null) return { label: "Spent", text: moneyText(spent, currency), isOver: false };
  const left = budget - spent;
  if (left < 0) return { label: "Too much spent", text: `${moneyText(-left, currency)} over budget`, isOver: true };
  return { label: "Left to spend", text: moneyText(left, currency), isOver: false };
}

/** Like "৳14,350 of ৳20,000 spent". */
export const spentText = ({ spent, budget, currency }: Pick<MoneyOverview, "spent" | "budget" | "currency">): string =>
  budget === null ? "No budget for this month" : `${moneyText(spent, currency)} of ${moneyText(budget, currency)} spent`;

/** From 0 to 1, only for the length of a bar. */
export const shareOf = (part: number, all: number): number => (all <= 0 ? 0 : Math.min(part / all, 1));

export const noCategory = "No category";
export const kindNames: Record<EntryKind, string> = { spending: "Spending", income: "Income" };

export const entryTitle = ({ note, category, kind }: Pick<Entry, "note" | "category" | "kind">): string => note || category?.name || kindNames[kind];
/** The line below the title, like "4:00 pm, Food". What is the title already is left out. */
export function entryDetail(entry: Entry, today?: Day): string {
  const { day, time, category } = entry;
  const name = category?.name === entryTitle(entry) ? null : category?.name;
  return [today !== undefined && dayText(day, today), time !== null && timeText(time), name].filter(Boolean).join(", ");
}
/** Income has a plus. */
export const entryAmount = ({ kind, amount, currency }: Entry): string => `${kind === "income" ? "+" : ""}${moneyText(amount, currency)}`;

export interface EntryDay {
  day: Day;
  spent: number;
  entries: Entry[];
}

/** Newest day first, and inside a day the latest first. The sum of a day has only spending. All are in one currency. */
export function entriesByDay(entries: Entry[]): EntryDay[] {
  const days = new Map<Day, Entry[]>();
  for (const entry of [...entries].sort(newestFirst)) days.set(entry.day, [...(days.get(entry.day) ?? []), entry]);
  return [...days].map(([day, all]) => ({
    day,
    entries: all,
    spent: all.reduce((sum, { kind, amount }) => (kind === "spending" ? sum + amount : sum), 0),
  }));
}
const compare = (a: string, b: string) => (a < b ? 1 : a > b ? -1 : 0);
/** Without a time, an entry comes after the ones with a time. */
export const newestFirst = (a: Entry, b: Entry): number =>
  compare(a.day, b.day) || compare(a.time ?? "", b.time ?? "") || compare(a.createdAt, b.createdAt) || compare(a.id, b.id);

/** The first `most` entries of these days, for a long month. */
export function firstEntries(days: EntryDay[], most: number): EntryDay[] {
  let room = most;
  return days.flatMap((one) => {
    if (room <= 0) return [];
    const entries = one.entries.slice(0, room);
    room -= entries.length;
    return [{ ...one, entries }];
  });
}

/** Nobody has paid for something on a day that is still to come. */
export function requireEntryDay(day: Day, today: Day): void {
  if (day > today) throw refusedInput("day", "Please choose today or an earlier day.");
  if (day < firstMoneyDay) throw refusedInput("day", "This is too long ago.");
}
export function requireBudgetMonth(month: Month, today: Day): void {
  if (month > monthOf(today) || month < monthOf(firstMoneyDay)) throw refusedInput("month", "Please choose this month or an earlier one.");
}
