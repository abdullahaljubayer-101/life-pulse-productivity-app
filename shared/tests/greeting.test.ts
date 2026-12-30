import { expect, test } from "vitest";
import { greetingAt, longDate } from "../src/index.ts";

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
