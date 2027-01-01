import { z } from "zod";
import { entryKinds } from "../money.ts";
import { groupSchema } from "../group.ts";
import { currencyCodes } from "../preferences.ts";
import { categoryKinds, priorities, todoSchema } from "../todo.ts";

// Everything that the phone keeps, as it is saved and without any sum. The phone works out the rest itself.

const when = z.iso.datetime();
/** An API from before groups does not send these. */
const idOrNobody = z.uuid().nullable().default(null);

export const categoryRowSchema = z.object({ id: z.uuid(), kind: z.enum(categoryKinds), name: z.string() });

export const projectRowSchema = z.object({
  id: z.uuid(),
  name: z.string(),
  deadline: z.string().nullable(),
  finishedAt: when.nullable(),
  createdAt: when,
  isSample: z.boolean(),
  /** `null` for a private one. */
  groupId: idOrNobody,
  sharedBy: idOrNobody,
});

export const todoRowSchema = z.object({
  id: z.uuid(),
  title: z.string(),
  notes: z.string(),
  dueDay: z.string().nullable(),
  dueTime: z.string().nullable(),
  priority: z.enum(priorities),
  categoryId: z.uuid().nullable(),
  projectId: z.uuid().nullable(),
  repeat: todoSchema.shape.repeat,
  reminderMinutes: z.number().nullable(),
  steps: todoSchema.shape.steps,
  completedAt: when.nullable(),
  createdAt: when,
  isSample: z.boolean(),
  /** When the person has last changed it or ticked something off. */
  changedAt: when.nullable(),
  /** The finished to-do that this one came after, because it repeats. */
  followsId: z.uuid().nullable(),
  /** The one of its project. */
  groupId: idOrNobody,
  addedBy: idOrNobody,
  assigneeId: idOrNobody,
  completedBy: idOrNobody,
});

/** A group of the person, with the names of everybody who stands at one of its projects and to-dos. */
export const groupRowSchema = groupSchema.extend({
  /** The id of the person who uses the phone. */
  myId: z.uuid(),
  /** People who have left, but still stand somewhere. */
  others: z.array(z.object({ id: z.uuid(), name: z.string() })),
});
export type GroupRow = z.infer<typeof groupRowSchema>;

export const habitRowSchema = z.object({
  id: z.uuid(),
  name: z.string(),
  goal: z.number(),
  unit: z.string(),
  reminderTime: z.string().nullable(),
  round: z.number(),
  stoppedAt: when.nullable(),
  createdAt: when,
  isSample: z.boolean(),
});

export const habitDayRowSchema = z.object({ habitId: z.uuid(), day: z.string(), count: z.number(), goal: z.number(), round: z.number() });

export const entryRowSchema = z.object({
  id: z.uuid(),
  kind: z.enum(entryKinds),
  amount: z.number(),
  currency: z.enum(currencyCodes),
  note: z.string(),
  categoryId: z.uuid().nullable(),
  day: z.string(),
  time: z.string().nullable(),
  createdAt: when,
  isSample: z.boolean(),
});

/** Counts from its month on, until there is one for a later month. `null` means that there is none from here on. */
export const budgetRowSchema = z.object({
  currency: z.enum(currencyCodes),
  month: z.string(),
  amount: z.number().nullable(),
  isSample: z.boolean(),
});

/** In the order in which the API sends them. */
export const rowSchemas = {
  categories: categoryRowSchema,
  projects: projectRowSchema,
  todos: todoRowSchema,
  habits: habitRowSchema,
  habitDays: habitDayRowSchema,
  entries: entryRowSchema,
  budgets: budgetRowSchema,
};
export type RowKind = keyof typeof rowSchemas;
export const rowKinds = Object.keys(rowSchemas) as RowKind[];

export type Rows = { [Kind in RowKind]: z.infer<(typeof rowSchemas)[Kind]> };
export type CategoryRow = Rows["categories"];
export type ProjectRow = Rows["projects"];
export type TodoRow = Rows["todos"];
export type HabitRow = Rows["habits"];
export type HabitDayRow = Rows["habitDays"];
export type EntryRow = Rows["entries"];
export type BudgetRow = Rows["budgets"];

/** A group has only these two kinds. Everything else always belongs to a person. */
export const sharedKinds = ["projects", "todos"] as const;
/** The group that a row belongs to, or `null`. Rows that an older app has written do not say it. */
export const groupOfRow = (row: object | undefined): string | null => (row as { groupId?: string | null } | undefined)?.groupId ?? null;

/** What a row is called among the rows of its kind. */
export const keyOfRow: { [Kind in RowKind]: (row: Rows[Kind]) => string } = {
  categories: ({ id }) => id,
  projects: ({ id }) => id,
  todos: ({ id }) => id,
  habits: ({ id }) => id,
  habitDays: ({ habitId, day }) => `${habitId} ${day}`,
  entries: ({ id }) => id,
  budgets: ({ currency, month }) => `${currency} ${month}`,
};
