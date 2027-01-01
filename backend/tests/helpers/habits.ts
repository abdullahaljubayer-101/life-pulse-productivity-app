import { randomUUID } from "node:crypto";
import { addDays } from "@life-pulse/shared";
import type { StoredHabit, StoredHabitDay } from "../../src/ports/habit-repository.ts";
import type { User } from "../../src/ports/user-repository.ts";
import { noon } from "./people.ts";

type NewHabit = StoredHabit & { days: StoredHabitDay[] };

export const aHabitDay = (day: string, change: Partial<StoredHabitDay> = {}): StoredHabitDay => ({
  day,
  count: 1,
  goal: 1,
  round: 1,
  tapIds: [],
  tickedAt: null,
  ...change,
});

/** All days from the first to the last one, done once each. */
export function daysFrom(first: string, last: string, change: Partial<StoredHabitDay> = {}): StoredHabitDay[] {
  const days: StoredHabitDay[] = [];
  for (let day = first; day <= last; day = addDays(day, 1)) days.push(aHabitDay(day, change));
  return days;
}

export const aStoredHabit = (owner: User, change: Partial<NewHabit> = {}): NewHabit => ({
  id: randomUUID(),
  ownerId: owner.id,
  name: "Read",
  goal: 1,
  unit: "",
  reminderTime: null,
  round: 1,
  stoppedAt: null,
  createdAt: noon,
  isSample: false,
  changedAt: null, fieldTimes: {},
  days: [],
  ...change,
});
