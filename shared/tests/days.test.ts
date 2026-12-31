import { describe, expect, test } from "vitest";
import {
  addDays, addMonths, dayIn, dayText, daysBetween, daysLeftText, isDay, isTime, longDayText, momentOf, timeIn, timeText, weekdayOf, weeksOfMonth,
} from "../src/index.ts";

const at = (text: string) => new Date(text);

test("days are counted over the end of a month and of a year, and over 29 February", () => {
  expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
  expect(addDays("2028-02-28", 1)).toBe("2028-02-29");
  expect(addDays("2027-02-28", 1)).toBe("2027-03-01");
  expect(addDays("2027-01-01", -1)).toBe("2026-12-31");
  expect(daysBetween("2026-12-31", "2028-01-01")).toBe(366);
});

test("the week starts on Monday", () => {
  expect(weekdayOf("2026-12-28")).toBe(1);
  expect(weekdayOf("2026-12-31")).toBe(4);
  expect(weekdayOf("2027-01-03")).toBe(7);
  expect(weekdayOf("1969-12-31")).toBe(3);
});

test("a month has whole weeks, and days of other months are empty", () => {
  const january = weeksOfMonth("2027-01-15");
  expect(january).toHaveLength(5);
  expect(january[0]).toEqual([null, null, null, null, "2027-01-01", "2027-01-02", "2027-01-03"]);
  expect(january[4]?.[6]).toBe("2027-01-31");
  // February 2027 starts on a Monday and has exactly four weeks.
  expect(weeksOfMonth("2027-02-10").flat()).toHaveLength(28);
});

test("months are counted over the end of a year", () => {
  expect(addMonths("2026-12-31", 1)).toBe("2027-01-01");
  expect(addMonths("2027-01-31", -1)).toBe("2026-12-01");
  expect(addMonths("2027-01-31", 1)).toBe("2027-02-01");
});

test.each(["2027-02-29", "2027-13-01", "2027-00-10", "2027-1-1", "31.12.2026", "", "2027-04-31", "0001-01-01"])("%j is not a day", (text) => {
  expect(isDay(text)).toBe(false);
});

test("only real days and times are taken", () => {
  expect(isDay("2028-02-29")).toBe(true);
  expect(["00:00", "23:59"].every(isTime)).toBe(true);
  expect(["24:00", "9:00", "12:60", "12:00:00", ""].some(isTime)).toBe(false);
});

describe("time zones", () => {
  test("at the same moment, it can be two different days", () => {
    const moment = at("2026-12-31T19:30:00Z");
    expect(dayIn("Asia/Dhaka", moment)).toBe("2027-01-01");
    expect(dayIn("Europe/Berlin", moment)).toBe("2026-12-31");
    expect(dayIn("America/Los_Angeles", moment)).toBe("2026-12-31");
    expect(timeIn("Asia/Dhaka", moment)).toBe("01:30");
  });

  test("midnight is the start of the new day", () => {
    expect(dayIn("Asia/Dhaka", at("2026-12-31T18:00:00Z"))).toBe("2027-01-01");
    expect(timeIn("Asia/Dhaka", at("2026-12-31T18:00:00Z"))).toBe("00:00");
    expect(dayIn("Asia/Dhaka", at("2026-12-31T17:59:59Z"))).toBe("2026-12-31");
  });

  test.each([
    ["Asia/Dhaka", "2027-01-01", "09:00", "2027-01-01T03:00:00Z"],
    // A quarter of an hour and half an hour exist too.
    ["Asia/Kathmandu", "2027-01-01", "09:00", "2027-01-01T03:15:00Z"],
    ["America/St_Johns", "2027-01-01", "09:00", "2027-01-01T12:30:00Z"],
    // The far ends of the map.
    ["Pacific/Kiritimati", "2027-01-01", "00:00", "2026-12-31T10:00:00Z"],
    ["Pacific/Pago_Pago", "2027-01-01", "23:00", "2027-01-02T10:00:00Z"],
    // The same time on the clock is another moment in summer.
    ["Europe/Berlin", "2027-01-15", "09:00", "2027-01-15T08:00:00Z"],
    ["Europe/Berlin", "2027-07-15", "09:00", "2027-07-15T07:00:00Z"],
    // The mornings after both changes in New York.
    ["America/New_York", "2027-03-14", "09:00", "2027-03-14T13:00:00Z"],
    ["America/New_York", "2027-11-07", "09:00", "2027-11-07T14:00:00Z"],
  ])("in %s, %s at %s is %s", (timeZone, day, time, moment) => {
    expect(momentOf(day, time, timeZone)).toEqual(at(moment));
  });

  test("a time that is missing because the clock is set forward comes an hour later", () => {
    const moment = momentOf("2027-03-14", "02:30", "America/New_York");
    expect(moment).toEqual(at("2027-03-14T07:30:00Z"));
    expect(timeIn("America/New_York", moment)).toBe("03:30");
  });

  test("a time that comes twice because the clock is set back is the first one", () => {
    expect(momentOf("2027-11-07", "01:30", "America/New_York")).toEqual(at("2027-11-07T05:30:00Z"));
    expect(momentOf("2027-10-31", "01:30", "Europe/Dublin")).toEqual(at("2027-10-31T00:30:00Z"));
  });
});

test("days are written as people say them", () => {
  const today = "2026-12-31";
  expect(["2026-12-30", "2026-12-31", "2027-01-01", "2027-01-02", "2027-01-06"].map((day) => dayText(day, today))).toEqual([
    "Yesterday", "Today", "Tomorrow", "Saturday", "Wednesday",
  ]);
  // In a week it is the same weekday as today, so the date says it better.
  expect(dayText("2027-01-07", today)).toBe("Thursday, 7 January 2027");
  expect(dayText("2026-12-29", today)).toBe("Tuesday, 29 December");
  expect(longDayText("2026-12-31", today)).toBe("Thursday, 31 December");
  expect(["00:05", "09:00", "12:00", "17:30"].map(timeText)).toEqual(["12:05 am", "9:00 am", "12:00 pm", "5:30 pm"]);
});

test("a deadline counts its days", () => {
  const today = "2026-12-31";
  expect(["2027-01-02", "2027-01-01", "2026-12-31", "2026-12-30", "2026-12-21"].map((day) => daysLeftText(day, today))).toEqual([
    "2 days left", "1 day left", "Last day", "1 day late", "10 days late",
  ]);
});
