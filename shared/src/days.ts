// A day like "2026-12-31" and a time like "17:30" belong to no time zone: a to-do for Friday is for Friday, wherever
// somebody is. They are plain text everywhere, also in the database. Only "today" and reminders need the time zone.

/** A day of the calendar, like "2026-12-31". Texts like this can be compared and sorted as they are. */
export type Day = string;
/** A time of the day, like "17:30". */
export type Time = string;

export const weekdayNames = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"] as const;
export const monthNames = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
] as const;

const dayLength = 24 * 60 * 60_000;
const pad = (number: number, length = 2) => String(number).padStart(length, "0");

export function partsOfDay(day: Day): { year: number; month: number; date: number } {
  const [year = 0, month = 0, date = 0] = day.split("-").map(Number);
  return { year, month, date };
}

export const dayFrom = (year: number, month: number, date: number): Day => `${pad(year, 4)}-${pad(month)}-${pad(date)}`;

/** A number for each day, one more than for the day before. */
export const placeOfDay = (day: Day): number => Date.parse(`${day}T00:00:00Z`) / dayLength;
const fromNumber = (number: number): Day => new Date(number * dayLength).toISOString().slice(0, 10);

export const addDays = (day: Day, count: number): Day => fromNumber(placeOfDay(day) + count);
/** How many days `to` comes after `from`. Before it, the number is negative. */
export const daysBetween = (from: Day, to: Day): number => placeOfDay(to) - placeOfDay(from);

/** 1 is Monday and 7 is Sunday. */
export function weekdayOf(day: Day): number {
  // 1 January 1970 was a Thursday.
  return ((((placeOfDay(day) + 3) % 7) + 7) % 7) + 1;
}

export const daysInMonth = (year: number, month: number): number => new Date(Date.UTC(year, month, 0)).getUTCDate();

/** The first day of the month that comes `count` months after the one of this day. */
export function addMonths(day: Day, count: number): Day {
  const { year, month } = partsOfDay(day);
  const months = year * 12 + (month - 1) + count;
  return dayFrom(Math.floor(months / 12), (months % 12) + 1, 1);
}

/** Whole weeks from Monday to Sunday that hold the month of this day. `null` stands for a day of another month. */
export function weeksOfMonth(day: Day): (Day | null)[][] {
  const { year, month } = partsOfDay(day);
  const days = Array.from({ length: daysInMonth(year, month) }, (_, index) => dayFrom(year, month, index + 1));
  const empty = (count: number) => Array<null>(count).fill(null);
  const all = [...empty(weekdayOf(days[0]!) - 1), ...days];
  const whole = [...all, ...empty((7 - (all.length % 7)) % 7)];
  return Array.from({ length: whole.length / 7 }, (_, week) => whole.slice(week * 7, week * 7 + 7));
}

export function isDay(text: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) return false;
  const { year, month, date } = partsOfDay(text);
  return year >= 1900 && year <= 2200 && month >= 1 && month <= 12 && date >= 1 && date <= daysInMonth(year, month);
}

export const isTime = (text: string): boolean => /^([01]\d|2[0-3]):[0-5]\d$/.test(text);

/** Making one takes a phone much longer than using it. */
const clocks = new Map<string, Intl.DateTimeFormat>();

function clockIn(timeZone: string): Intl.DateTimeFormat {
  const known = clocks.get(timeZone);
  if (known) return known;
  const clock = new Intl.DateTimeFormat("en-GB", {
    year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone,
  });
  clocks.set(timeZone, clock);
  return clock;
}

/** What the calendar and the clock on the wall show at this moment. */
function wallClock(moment: Date, timeZone: string): { day: Day; time: Time } {
  // Some phones write midnight as 24.
  const parts = clockIn(timeZone).formatToParts(moment);
  const part = (type: Intl.DateTimeFormatPartTypes) => Number(parts.find((one) => one.type === type)?.value ?? 0);
  return {
    day: dayFrom(part("year"), part("month"), part("day")),
    time: `${pad(part("hour") % 24)}:${pad(part("minute"))}`,
  };
}

/** Which day it is now for somebody in this time zone. */
export const dayIn = (timeZone: string, now: Date): Day => wallClock(now, timeZone).day;
/** What the clock says there now. */
export const timeIn = (timeZone: string, now: Date): Time => wallClock(now, timeZone).time;

const minute = 60_000;

/**
 * The moment when the clock in this time zone shows this day and time.
 *
 * When a clock is set forward, an hour is missing. A time inside it counts from the hour before, so 2:30 becomes 3:30.
 * When it is set back, an hour comes twice, and the first one counts.
 */
export function momentOf(day: Day, time: Time, timeZone: string): Date {
  const wanted = Date.parse(`${day}T${time}:00Z`);
  /** How far the clock there is ahead of UTC at this moment. */
  const lead = (moment: number) => {
    const { day, time } = wallClock(new Date(moment), timeZone);
    return Date.parse(`${day}T${time}:00Z`) - moment;
  };
  // The clock can change once in the hours around. These are the leads before and after that.
  const [before, after] = [lead(wanted - 24 * 60 * minute), lead(wanted + 24 * 60 * minute)];
  const fits = [wanted - before, wanted - after].filter((moment) => moment + lead(moment) === wanted);
  return new Date(fits.length > 0 ? Math.min(...fits) : wanted - before);
}

/** Like "5:30 pm". */
export function timeText(time: Time): string {
  const [hour = 0, minutes = 0] = time.split(":").map(Number);
  return `${hour % 12 || 12}:${pad(minutes)} ${hour < 12 ? "am" : "pm"}`;
}

/** Like "Wednesday, 30 December", and with the year when it is another one than today. */
export function longDayText(day: Day, today: Day): string {
  const { year, month, date } = partsOfDay(day);
  const text = `${weekdayNames[weekdayOf(day) - 1]}, ${date} ${monthNames[month - 1]}`;
  return year === partsOfDay(today).year ? text : `${text} ${year}`;
}

/** As short as it is clear: "Today", "Tomorrow", "Yesterday", the weekday for the next days, or the whole date. */
export function dayText(day: Day, today: Day): string {
  const distance = daysBetween(today, day);
  if (distance === 0) return "Today";
  if (distance === 1) return "Tomorrow";
  if (distance === -1) return "Yesterday";
  if (distance > 1 && distance < 7) return weekdayNames[weekdayOf(day) - 1]!;
  return longDayText(day, today);
}

/** Like "December 2026". */
export function monthText(day: Day): string {
  const { year, month } = partsOfDay(day);
  return `${monthNames[month - 1]} ${year}`;
}

/** Like "2 days left", for the deadline of a project. */
export function daysLeftText(deadline: Day, today: Day): string {
  const left = daysBetween(today, deadline);
  if (left === 0) return "Last day";
  const days = `${Math.abs(left)} ${Math.abs(left) === 1 ? "day" : "days"}`;
  return left > 0 ? `${days} left` : `${days} late`;
}
