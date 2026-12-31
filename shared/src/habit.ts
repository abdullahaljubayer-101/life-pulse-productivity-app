import { z } from "zod";
import { optionalTextSchema, textSchema, timeSchema } from "./inputs.ts";
import { newIdSchema } from "./new-id.ts";

// What both apps send and get for habits. The messages stand under the inputs.

/** Today and this many days before it can be ticked off. */
export const daysToCorrect = 7;
export const habitLengths = { name: 60, unit: 20 } as const;
export const mostTimes = 999;
/** Nobody drinks more glasses than this on one day. The API stops counting here. */
export const mostCounted = 9999;

const wholeNumber = `Please use a whole number from 1 to ${mostTimes}.`;

const habitFields = {
  name: textSchema(habitLengths.name, "Please write a name."),
  /** How often on each day. With 1, the habit is ticked off. With more, it is counted. */
  goal: z.int(wholeNumber).min(1, wholeNumber).max(mostTimes, wholeNumber),
  /** What is counted, like "glasses". */
  unit: optionalTextSchema(habitLengths.unit),
  /** Like "20:00", on each day. */
  reminderTime: timeSchema.nullable(),
};

export const newHabitSchema = z.object({
  id: newIdSchema,
  name: habitFields.name,
  goal: habitFields.goal.default(1),
  unit: habitFields.unit.default(""),
  reminderTime: habitFields.reminderTime.default(null),
});
export const changeHabitSchema = z.object({ ...habitFields, isStopped: z.boolean() }).partial();

/** Sets a day and does not switch it, so the same request twice does no harm. */
export const tickHabitSchema = z.object({ isDone: z.boolean() });
/**
 * One more or one less. The API adds it to what is there, so two devices that each add one make two. The id belongs to
 * the tap: a request that arrives twice counts once.
 */
export const countHabitSchema = z.object({ tapId: z.uuid(), add: z.literal([1, -1]) });

export const habitDaySchema = z.object({
  /** Like "2026-12-31". */
  day: z.string(),
  count: z.number(),
  /** The goal of this day. A new goal of the habit does not change the days before it. */
  goal: z.number(),
  /** From before the habit was stopped and started again, so it does not belong to the streak of now. */
  isEarlier: z.boolean(),
});

export const habitSchema = z.object({
  id: z.uuid(),
  name: z.string(),
  goal: z.number(),
  unit: z.string(),
  reminderTime: z.string().nullable(),
  stoppedAt: z.iso.datetime().nullable(),
  createdAt: z.iso.datetime(),
  isSample: z.boolean(),
  /** Today and the days that can still be corrected, the oldest first. */
  days: z.array(habitDaySchema),
  /** How many days in a row were done right before the first one of `days`. Together they give the streak of now. */
  streakBefore: z.number(),
  /** The longest one ever, also from before the habit was stopped. */
  longestStreak: z.number(),
});
export const habitsSchema = z.object({ habits: z.array(habitSchema) });

/** A habit with some of its days, for the calendar and for the file with all data. */
export const habitDaysSchema = z.object({
  id: z.uuid(),
  name: z.string(),
  days: z.array(habitDaySchema.pick({ day: true, count: true, goal: true })),
});

export type HabitDay = z.infer<typeof habitDaySchema>;
export type Habit = z.infer<typeof habitSchema>;
export type NewHabit = z.infer<typeof newHabitSchema>;
export type ChangeHabit = z.infer<typeof changeHabitSchema>;
export type HabitDays = z.infer<typeof habitDaysSchema>;
