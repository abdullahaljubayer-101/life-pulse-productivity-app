import { randomUUID } from "node:crypto";
import { addDays, dayIn, momentOf, type Day } from "@life-pulse/shared";
import type { StoredHabit, StoredHabitDay } from "../ports/habit-repository.ts";
import type { User } from "../ports/user-repository.ts";

interface Sample {
  name: string;
  goal?: number;
  unit?: string;
  /** What was counted on each day, today first. Nothing was done on the days with a zero. */
  counts: number[];
}

const times = (days: number, count: number) => Array.from({ length: days }, () => count);

const habits: Sample[] = [
  // Not done yet today. The longest streak is an older one.
  { name: "Read 20 minutes", counts: [0, ...times(12, 1), 0, ...times(21, 1)] },
  { name: "Walk 30 minutes", counts: [...times(5, 1), 0, 0, 1, 1, 0, 1, 1, 1, 0, 1, 1] },
  { name: "Drink 8 glasses", goal: 8, unit: "glasses", counts: [6, 8, 8, 9, 5, 8, 8, 7, 8, 8, 8, 4, 8] },
];

/** The habits of Nadia. None of them reminds anybody. */
export function sampleHabits(owner: User, now: Date): (StoredHabit & { days: StoredHabitDay[] })[] {
  const today = dayIn(owner.timeZone, now);
  return habits.map(({ name, goal = 1, unit = "", counts }) => {
    const dayBefore = (daysAgo: number): Day => addDays(today, -daysAgo);
    return {
      id: randomUUID(),
      ownerId: owner.id,
      name,
      goal,
      unit,
      reminderTime: null,
      round: 1,
      stoppedAt: null,
      createdAt: momentOf(dayBefore(counts.length - 1), "00:00", owner.timeZone),
      isSample: true,
      changedAt: null, fieldTimes: {},
      days: counts.flatMap((count, daysAgo) => (count === 0 ? [] : [{ day: dayBefore(daysAgo), count, goal, round: 1, tapIds: [], tickedAt: null }])),
    };
  });
}
