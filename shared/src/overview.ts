import { z } from "zod";
import { groupSchema } from "./group.ts";
import { habitDaysSchema, habitSchema } from "./habit.ts";
import { daySchema } from "./inputs.ts";
import { entrySchema, moneyOverviewSchema } from "./money.ts";
import { maxLengths, projectSchema, todoSchema } from "./todo.ts";

// What looks into every part of the app at once: Home, the calendar, the search and the samples. Lists of habits and
// to-dos have the same names everywhere, so both apps can show a quick change in all of them.

/** Each number on Home comes from the database with every question. */
export const homeSchema = z.object({
  /** The open ones until today, and those that were finished today. */
  todos: z.array(todoSchema),
  /** The ones that are not stopped. */
  habits: z.array(habitSchema),
  /** This month. */
  money: moneyOverviewSchema,
  /** The unfinished one with the next deadline. */
  project: projectSchema.nullable(),
});

/** At most this many days at once. A page of the calendar has one month. */
export const longestCalendar = 62;
export const calendarQuestionSchema = z.object({ from: daySchema, to: daySchema });
export const calendarHabitSchema = habitDaysSchema.extend({ reminderTime: z.string().nullable(), isStopped: z.boolean() });
export const calendarSchema = z.object({
  /** The ones of these days, and the open ones that come again until then. */
  todos: z.array(todoSchema),
  projects: z.array(projectSchema),
  /** All habits with the days that have a number. The name is another one, because these are no whole habits. */
  habitDays: z.array(calendarHabitSchema),
  /** In every currency, because each one stands next to its own. */
  entries: z.array(entrySchema),
});

export const searchQuestionSchema = z.object({
  text: z.string("Please write what you are looking for.").trim().min(1).max(maxLengths.search, "This is too long."),
});
export const searchSchema = z.object({
  todos: z.array(todoSchema),
  projects: z.array(projectSchema),
  habits: z.array(habitSchema),
  entries: z.array(entrySchema),
  groups: z.array(groupSchema),
});

/** What "Remove the sample data" would delete. `changed` are the ones that the person has changed or ticked off. */
export const samplesSchema = z.object({
  todos: z.number(),
  projects: z.number(),
  habits: z.number(),
  entries: z.number(),
  groups: z.number(),
  changed: z.number(),
});

export type Home = z.infer<typeof homeSchema>;
export type Calendar = z.infer<typeof calendarSchema>;
export type CalendarHabit = z.infer<typeof calendarHabitSchema>;
export type Found = z.infer<typeof searchSchema>;
export type Samples = z.infer<typeof samplesSchema>;
