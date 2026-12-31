import { expect, test } from "vitest";
import { clockTime, dayAndTime, greetingAt, hourOf, longDate } from "../src/index.ts";

test.each([
  [4, "Good evening"],
  [5, "Good morning"],
  [11, "Good morning"],
  [12, "Good afternoon"],
  [17, "Good afternoon"],
  [18, "Good evening"],
  [0, "Good evening"],
])("at %i o'clock: %s", (hour, greeting) => {
  expect(greetingAt(hour)).toBe(greeting);
});

test("writes a date like in the design", () => {
  expect(longDate(new Date(2026, 11, 30, 9))).toBe("Wednesday, 30 December");
});

test.each([
  ["2026-12-30T12:40:00Z", "Asia/Dhaka", "6:40 pm", "Wednesday at 6:40 pm"],
  ["2026-12-30T18:05:00Z", "Asia/Dhaka", "12:05 am", "Thursday at 12:05 am"],
  ["2026-12-30T12:00:00Z", "Europe/London", "12:00 pm", "Wednesday at 12:00 pm"],
  ["2026-12-30T14:15:00Z", "Asia/Kathmandu", "8:00 pm", "Wednesday at 8:00 pm"],
])("%s in %s is %s", (moment, timeZone, clock, dayAndClock) => {
  const date = new Date(moment);
  expect([clockTime(date, timeZone), dayAndTime(date, timeZone)]).toEqual([clock, dayAndClock]);
});

test("knows the hour and the day of another time zone", () => {
  const evening = new Date("2026-12-30T18:05:00Z");
  expect([hourOf(evening, "Asia/Dhaka"), hourOf(evening, "Europe/London")]).toEqual([0, 18]);
  expect(longDate(evening, "Asia/Dhaka")).toBe("Thursday, 31 December");
});
