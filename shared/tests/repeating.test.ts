import { describe, expect, test } from "vitest";
import { dueDaysBetween, nextAfterFinishing, nextDay, repeatText, ruleFrom, shortMonthText, type Day, type RepeatChoice, type RepeatRule } from "../src/index.ts";

const daily: RepeatRule = { every: "day", until: null };
const monthly = (date: number): RepeatRule => ({ every: "month", date, until: null });
const yearly = (month: number, date: number): RepeatRule => ({ every: "year", month, date, until: null });
const weekly = (...weekdays: number[]): RepeatRule => ({ every: "week", weekdays, until: null });

/** The next days one after another, as they come when each one is finished on its day. */
function nextOnes(rule: RepeatRule, day: Day, count: number): Day[] {
  const days: Day[] = [];
  let next = nextDay(rule, day);
  while (next !== null && days.length < count) {
    days.push(next);
    next = nextDay(rule, next);
  }
  return days;
}

test("every day goes over the end of the year", () => {
  expect(nextOnes(daily, "2026-12-30", 3)).toEqual(["2026-12-31", "2027-01-01", "2027-01-02"]);
});

test("chosen weekdays come in their order, and go on in the next week", () => {
  // From a Thursday.
  expect(nextOnes(weekly(1, 5), "2026-12-31", 4)).toEqual(["2027-01-01", "2027-01-04", "2027-01-08", "2027-01-11"]);
  expect(nextOnes(weekly(4), "2026-12-31", 2)).toEqual(["2027-01-07", "2027-01-14"]);
});

describe("every month", () => {
  test("a month that is too short uses its last day, and the next one goes back to the chosen day", () => {
    expect(nextOnes(monthly(31), "2027-01-31", 5)).toEqual(["2027-02-28", "2027-03-31", "2027-04-30", "2027-05-31", "2027-06-30"]);
    expect(nextOnes(monthly(30), "2027-01-30", 2)).toEqual(["2027-02-28", "2027-03-30"]);
    expect(nextOnes(monthly(29), "2028-01-29", 2)).toEqual(["2028-02-29", "2028-03-29"]);
    expect(nextOnes(monthly(29), "2027-01-29", 2)).toEqual(["2027-02-28", "2027-03-29"]);
  });

  test("December is followed by January", () => {
    expect(nextOnes(monthly(31), "2026-12-31", 2)).toEqual(["2027-01-31", "2027-02-28"]);
  });
});

test("a yearly to-do on 29 February uses 28 February in other years", () => {
  expect(nextOnes(yearly(2, 29), "2028-02-29", 4)).toEqual(["2029-02-28", "2030-02-28", "2031-02-28", "2032-02-29"]);
});

test("it ends on its end date, and that day still counts", () => {
  expect(nextOnes({ ...daily, until: "2027-01-02" }, "2026-12-31", 5)).toEqual(["2027-01-01", "2027-01-02"]);
  expect(nextDay({ ...monthly(31), until: "2027-02-27" }, "2027-01-31")).toBeNull();
});

describe("the next one after finishing", () => {
  test("missed dates are skipped, and it is always after today", () => {
    expect(nextAfterFinishing(daily, "2026-12-20", "2026-12-31")).toBe("2027-01-01");
    expect(nextAfterFinishing(monthly(31), "2026-10-31", "2027-02-10")).toBe("2027-02-28");
    // The last date is today, so today's one is finished with it.
    expect(nextAfterFinishing(weekly(4), "2026-12-24", "2026-12-31")).toBe("2027-01-07");
    expect(nextAfterFinishing(yearly(2, 29), "2024-02-29", "2026-12-31")).toBe("2027-02-28");
  });

  test("on time and early, it is the one after its date", () => {
    expect(nextAfterFinishing(monthly(31), "2027-01-31", "2027-01-31")).toBe("2027-02-28");
    expect(nextAfterFinishing(monthly(31), "2027-02-28", "2027-02-20")).toBe("2027-03-31");
  });

  test("a late one with an end that has passed does not come again", () => {
    expect(nextAfterFinishing({ ...daily, until: "2026-12-25" }, "2026-12-20", "2026-12-31")).toBeNull();
  });
});

describe("on the pages of the calendar", () => {
  test("it is on every one of its days, and first on its own date", () => {
    // The first date does not have to be one of the weekdays.
    expect(dueDaysBetween("2027-01-01", weekly(1), "2026-12-01", "2027-01-20")).toEqual(["2027-01-01", "2027-01-04", "2027-01-11", "2027-01-18"]);
  });

  test("a page far away starts in the right place", () => {
    expect(dueDaysBetween("2026-12-31", monthly(31), "2030-02-01", "2030-03-31")).toEqual(["2030-02-28", "2030-03-31"]);
    expect(dueDaysBetween("2026-12-31", { ...daily, until: "2027-01-05" }, "2027-02-01", "2027-02-28")).toEqual([]);
  });

  test("one that does not come again is there once", () => {
    expect(dueDaysBetween("2026-12-31", null, "2026-12-01", "2026-12-31")).toEqual(["2026-12-31"]);
    expect(dueDaysBetween("2026-12-31", null, "2027-01-01", "2027-01-31")).toEqual([]);
  });
});

test("the chosen day comes from the date of the to-do", () => {
  const choice = (every: "month" | "year"): RepeatChoice => ({ every, until: null });
  expect(ruleFrom(choice("month"), "2026-12-31")).toEqual(monthly(31));
  expect(ruleFrom(choice("year"), "2028-02-29")).toEqual(yearly(2, 29));
  expect(ruleFrom({ every: "week", weekdays: [5, 1, 5], until: null }, "2026-12-31")).toEqual(weekly(1, 5));
});

test("it is written as people say it, and short months are explained", () => {
  expect([daily, weekly(1), weekly(1, 4), weekly(1, 3, 5), weekly(1, 2, 3, 4, 5), monthly(1), yearly(1, 1)].map(repeatText)).toEqual([
    "every day", "every Monday", "every Monday and Thursday", "every Mon, Wed, Fri", "Monday to Friday", "every month", "every year",
  ]);
  expect(shortMonthText({ every: "month", until: null }, "2026-12-31")).toBe("On the 31st. A shorter month uses its last day.");
  expect(shortMonthText({ every: "month", until: null }, "2026-12-28")).toBeNull();
  expect(shortMonthText({ every: "year", until: null }, "2028-02-29")).toBe("On 29 February. Other years use 28 February.");
});
