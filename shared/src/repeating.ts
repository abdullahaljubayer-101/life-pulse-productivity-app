import { addDays, dayFrom, daysInMonth, partsOfDay, weekdayNames, weekdayOf, type Day } from "./days.ts";

/**
 * How a to-do comes again. "month" and "year" keep the chosen day, because the date of the to-do forgets it: after the
 * 31st of January comes the 28th of February, and then it has to be the 31st of March again.
 */
export type RepeatRule = (
  | { every: "day" }
  /** 1 is Monday and 7 is Sunday. */
  | { every: "week"; weekdays: number[] }
  | { every: "month"; date: number }
  | { every: "year"; month: number; date: number }
) & {
  /** The last day on which it can come. */
  until: Day | null;
};

/** What a person chooses. The day of the month and of the year come from the date of the to-do. */
export type RepeatChoice = { every: "day" | "month" | "year"; until: Day | null } | { every: "week"; weekdays: number[]; until: Day | null };

export function ruleFrom(choice: RepeatChoice, dueDay: Day): RepeatRule {
  const { month, date } = partsOfDay(dueDay);
  const { until } = choice;
  switch (choice.every) {
    case "day":
      return { every: "day", until };
    case "week":
      return { every: "week", weekdays: [...new Set(choice.weekdays)].sort((a, b) => a - b), until };
    case "month":
      return { every: "month", date, until };
    case "year":
      return { every: "year", month, date, until };
  }
}

/** The day in this month, or its last one when the month is too short. */
const inMonth = (year: number, month: number, date: number): Day => dayFrom(year, month, Math.min(date, daysInMonth(year, month)));

/** The first day after `after` on which it comes again. `null` when it has ended. */
export function nextDay(rule: RepeatRule, after: Day): Day | null {
  const day = firstAfter(rule, after);
  return rule.until !== null && day > rule.until ? null : day;
}

function firstAfter(rule: RepeatRule, after: Day): Day {
  const { year, month } = partsOfDay(after);
  switch (rule.every) {
    case "day":
      return addDays(after, 1);
    case "week": {
      const nextSeven = Array.from({ length: 7 }, (_, index) => addDays(after, index + 1));
      return nextSeven.find((day) => rule.weekdays.includes(weekdayOf(day))) ?? addDays(after, 7);
    }
    case "month": {
      const thisMonth = inMonth(year, month, rule.date);
      if (thisMonth > after) return thisMonth;
      return month === 12 ? inMonth(year + 1, 1, rule.date) : inMonth(year, month + 1, rule.date);
    }
    case "year": {
      const thisYear = inMonth(year, rule.month, rule.date);
      return thisYear > after ? thisYear : inMonth(year + 1, rule.month, rule.date);
    }
  }
}

/**
 * When a finished to-do comes again. Somebody who was late does not have to catch up: the missed dates are skipped, and
 * the next one is after today. Somebody who was early still gets the one after the date.
 */
export function nextAfterFinishing(rule: RepeatRule, dueDay: Day, today: Day): Day | null {
  return nextDay(rule, dueDay > today ? dueDay : today);
}

/** Every day from `from` to `to` on which it is due, first on its own date and then again and again. */
export function dueDaysBetween(dueDay: Day, rule: RepeatRule | null, from: Day, to: Day): Day[] {
  const days = dueDay >= from && dueDay <= to ? [dueDay] : [];
  if (!rule) return days;
  // Nothing before `from` is needed, so this does not count through years.
  let day = nextDay(rule, dueDay >= from ? dueDay : addDays(from, -1));
  while (day !== null && day <= to) {
    days.push(day);
    day = nextDay(rule, day);
  }
  return days;
}

const isEvery = (weekdays: number[], wanted: number[]) => weekdays.length === wanted.length && wanted.every((day) => weekdays.includes(day));

/** Like "every month" or "every Monday and Thursday". */
export function repeatText(rule: RepeatRule): string {
  if (rule.every !== "week") return `every ${rule.every}`;
  if (isEvery(rule.weekdays, [1, 2, 3, 4, 5, 6, 7])) return "every day";
  if (isEvery(rule.weekdays, [1, 2, 3, 4, 5])) return "Monday to Friday";
  const names = rule.weekdays.map((day) => weekdayNames[day - 1]!);
  if (names.length > 2) return `every ${names.map((name) => name.slice(0, 3)).join(", ")}`;
  return `every ${names.join(" and ")}`;
}

/** What happens in a month that is too short, for somebody who chooses such a day. */
export function shortMonthText(choice: RepeatChoice, dueDay: Day): string | null {
  const { month, date } = partsOfDay(dueDay);
  if (choice.every === "month" && date > 28) return `On the ${date}${date === 31 ? "st" : "th"}. A shorter month uses its last day.`;
  if (choice.every === "year" && month === 2 && date === 29) return "On 29 February. Other years use 28 February.";
  return null;
}
