import type { FieldTimes } from "@life-pulse/shared";
import type { Changed } from "./sync-repository.ts";
import type { SampleCount } from "./todo-repository.ts";

export interface StoredHabit {
  id: string;
  ownerId: string;
  name: string;
  /** How often on each day. */
  goal: number;
  unit: string;
  /** Like "20:00". */
  reminderTime: string | null;
  /** Goes up when a stopped habit starts again. A streak only has days of the same round. */
  round: number;
  stoppedAt: Date | null;
  createdAt: Date;
  /** One of the examples that a new account starts with. */
  isSample: boolean;
  /** When the person has last changed it or ticked it off. */
  changedAt: Date | null;
  /** When each part was changed last, for a change that comes late from a phone. */
  fieldTimes: FieldTimes;
}

export interface StoredHabitDay {
  /** Like "2026-12-31". */
  day: string;
  count: number;
  /** The goal and the round of this day. They stay when the habit changes later. */
  goal: number;
  round: number;
  /** The last taps that were counted here, so a request that arrives twice counts once. */
  tapIds: string[];
  /** When the person has last said that it is done or not done. Counting does not change it. */
  tickedAt: Date | null;
}

export interface HabitWithDays extends StoredHabit {
  /** The days from `since` on that have a row, the oldest first. */
  days: StoredHabitDay[];
  /** How many days in a row of this round were done right before `since`. */
  streakBefore: number;
  /** The longest streak of all rounds. */
  longestStreak: number;
}

export type HabitChange = Partial<Omit<StoredHabit, "id" | "ownerId" | "createdAt" | "isSample">>;

/** For the calendar and the export. */
export interface HabitDayCounts extends StoredHabit {
  days: Pick<StoredHabitDay, "day" | "count" | "goal">[];
}

/** Every method takes the owner, and finds nothing of anybody else. */
export interface HabitRepository {
  /** Leaves out an id that is there already, and is then `false`. */
  add(habits: (StoredHabit & { days: StoredHabitDay[] })[]): Promise<boolean>;
  find(ownerId: string, id: string, since: string): Promise<HabitWithDays | null>;
  /** Only in a transaction. Other requests that want to change this habit or its days wait until its end. */
  findToChange(ownerId: string, id: string, since: string): Promise<HabitWithDays | null>;
  /** All of them, also stopped ones, the oldest first. */
  list(ownerId: string, since: string): Promise<HabitWithDays[]>;
  listChanged(ownerId: string, changed: Changed): Promise<StoredHabit[]>;
  listChangedDays(ownerId: string, changed: Changed): Promise<(StoredHabitDay & { habitId: string })[]>;
  /** Every habit with its days from `from` to `to` that have a count, the oldest first. */
  listOfDays(ownerId: string, from: string, to: string): Promise<HabitDayCounts[]>;
  /** The ones with this text in their name. Running ones are first, then the newest. */
  search(ownerId: string, text: string, since: string, limit: number): Promise<HabitWithDays[]>;
  count(ownerId: string): Promise<number>;

  change(ownerId: string, id: string, change: HabitChange): Promise<boolean>;
  /** Writes these days, and leaves all others as they are. */
  saveDays(ownerId: string, id: string, days: StoredHabitDay[]): Promise<void>;
  remove(ownerId: string, id: string): Promise<boolean>;

  countSamples(ownerId: string): Promise<SampleCount>;
  removeSamples(ownerId: string): Promise<void>;
}
