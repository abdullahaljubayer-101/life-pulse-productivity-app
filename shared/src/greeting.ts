export function greetingAt(hour: number): string {
  if (hour >= 5 && hour < 12) return "Good morning";
  if (hour >= 12 && hour < 18) return "Good afternoon";
  return "Good evening";
}

// These read the single parts, because phones and browsers put them together in different ways.

function partsOf(date: Date, format: Intl.DateTimeFormatOptions, timeZone?: string) {
  const parts = new Intl.DateTimeFormat("en-GB", { ...format, timeZone }).formatToParts(date);
  return (type: Intl.DateTimeFormatPartTypes) => parts.find((one) => one.type === type)?.value ?? "";
}

/** An iPhone does not name the part when somebody asks for the weekday alone, so this always asks for the whole date. */
const dateParts = (date: Date, timeZone?: string) =>
  partsOf(date, { weekday: "long", day: "numeric", month: "long" }, timeZone);

/** Like "Wednesday, 30 December". Without a time zone, it is the one of the device. */
export function longDate(date: Date, timeZone?: string): string {
  const part = dateParts(date, timeZone);
  return `${part("weekday")}, ${part("day")} ${part("month")}`;
}

/** The hour from 0 to 23. */
export function hourOf(date: Date, timeZone?: string): number {
  // Some phones write midnight as 24.
  return Number(partsOf(date, { hour: "2-digit", hourCycle: "h23" }, timeZone)("hour")) % 24;
}

/** Like "5:30 pm". */
export function clockTime(date: Date, timeZone?: string): string {
  const minutes = partsOf(date, { hour: "2-digit", minute: "2-digit", hourCycle: "h23" }, timeZone)("minute");
  const hour = hourOf(date, timeZone);
  return `${hour % 12 || 12}:${minutes.padStart(2, "0")} ${hour < 12 ? "am" : "pm"}`;
}

/** Like "Thursday at 5:30 pm". */
export function dayAndTime(date: Date, timeZone?: string): string {
  return `${dateParts(date, timeZone)("weekday")} at ${clockTime(date, timeZone)}`;
}
