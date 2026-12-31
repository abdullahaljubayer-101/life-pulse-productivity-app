import { z } from "zod";
import { profileSchema } from "./account.ts";
import { habitDaysSchema, habitSchema } from "./habit.ts";
import { budgetSchema, entrySchema } from "./money.ts";
import { moneyCategorySchema, projectSchema, todoSchema } from "./todo.ts";

/** Everything that belongs to one person, to take along. It grows with each part of the app. */
export const exportSchema = z.object({
  app: z.literal("Life Pulse"),
  exportedAt: z.iso.datetime(),
  profile: profileSchema.pick({ name: true, email: true, timeZone: true, currency: true, theme: true, createdAt: true }),
  photo: z.object({ type: z.string(), base64: z.string() }).nullable(),
  todos: z.array(todoSchema),
  projects: z.array(projectSchema),
  /** The names of the ones for to-dos. */
  categories: z.array(z.string()),
  /** With every day that has a number. */
  habits: z.array(habitSchema.omit({ streakBefore: true, longestStreak: true, days: true }).extend({ days: habitDaysSchema.shape.days })),
  money: z.object({
    /** In every currency. The amounts are whole numbers of the smallest unit, like poisha. */
    entries: z.array(entrySchema),
    /** Each one counts from its month on, until the next one in the same currency. */
    budgets: z.array(budgetSchema),
    categories: z.array(moneyCategorySchema.omit({ id: true })),
  }),
});

export type Export = z.infer<typeof exportSchema>;
