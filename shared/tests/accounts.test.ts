import { describe, expect, it } from "vitest";
import {
  checkInputs,
  cityOf,
  currencies,
  initialOf,
  isTimeZone,
  newPasswordSchema,
  signUpSchema,
  timeZoneChoices,
  timeZones,
} from "../src/index.ts";

describe("inputs", () => {
  it("are cleaned up when they are right", () => {
    expect(checkInputs(signUpSchema, { name: " Nadia ", email: " Nadia@Example.com" })).toEqual({
      data: { name: "Nadia", email: "nadia@example.com" },
    });
  });

  it("get one message each when they are wrong", () => {
    expect(checkInputs(signUpSchema, { name: "", email: "nadia@example" })).toEqual({
      errors: { name: "Please enter your name.", email: "Please enter a whole email address, like nadia@example.com." },
    });
  });

  it.each([
    ["short1", "Please use at least 10 characters."],
    ["only letters here", "Please use at least one number."],
    ["1234567890", "Please use at least one letter from a to z."],
    [`a1${"ক".repeat(30)}`, "This password is too long."],
  ])("refuse the password %s", (password, message) => {
    expect(newPasswordSchema.safeParse(password).error?.issues[0]?.message).toBe(message);
  });
});

describe("the lists of the settings", () => {
  it("have only time zones that exist, and each city once", () => {
    expect(timeZones.filter((name) => !isTimeZone(name))).toEqual([]);
    expect(new Set(timeZones.map(cityOf)).size).toBe(timeZones.length);
  });

  it("also show a time zone that is not in our list", () => {
    const names = timeZoneChoices("Asia/Thimphu").map(({ name }) => name);
    expect(names).toContain("Thimphu");
    expect(names).toEqual(names.toSorted((a, b) => a.localeCompare(b)));
    expect(timeZoneChoices("Asia/Dhaka")).toHaveLength(timeZones.length);
  });

  it("know every currency that they show", () => {
    const names = new Intl.DisplayNames("en", { type: "currency" });
    for (const code of Object.keys(currencies)) expect(names.of(code)).not.toBe(code);
  });
});

it("a person without a photo gets the first letter", () => {
  expect(["nadia", " Tisha", "😀 Rafi", ""].map(initialOf)).toEqual(["N", "T", "😀", "?"]);
});
