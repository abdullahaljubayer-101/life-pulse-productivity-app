import { z } from "zod";
import { timeZoneSchema } from "../account.ts";
import { countHabitSchema, changeHabitSchema, newHabitSchema, tickHabitSchema } from "../habit.ts";
import { nextIdOf } from "../due.ts";
import { daySchema } from "../inputs.ts";
import { changeEntrySchema, isMonth, newEntrySchema, setBudgetSchema } from "../money.ts";
import { changeProjectSchema, changeTodoSchema, deleteProjectSchema, newCategorySchema, newProjectSchema, newTodoSchema, renameCategorySchema } from "../todo.ts";

// What somebody can change on the phone without internet. Each change is one line on the waiting list of the phone, and
// is sent as it is. The API checks the inputs with the same schemas as its other routes.

const change = <Kind extends string, Input extends z.ZodType>(kind: Kind, input: Input) =>
  z.object({
    /** A number that belongs to this change alone. The API remembers it, so a change that arrives twice counts once. */
    id: z.uuid(),
    /** The moment when the person did it, by the clock of the phone. */
    at: z.iso.datetime(),
    /** Says which day it was then for the person. */
    timeZone: timeZoneSchema,
    kind: z.literal(kind),
    /** What is changed or added. */
    rowId: z.uuid(),
    input,
  });
const nothing = z.object({});

export const changeSchema = z.discriminatedUnion("kind", [
  change("category.add", newCategorySchema.omit({ id: true })),
  change("category.rename", renameCategorySchema),
  change("category.remove", nothing),

  change("project.add", newProjectSchema.omit({ id: true })),
  change("project.change", changeProjectSchema),
  change("project.remove", deleteProjectSchema),

  change("todo.add", newTodoSchema.omit({ id: true })),
  change("todo.change", changeTodoSchema),
  change("todo.step", z.object({ stepId: z.uuid(), isDone: z.boolean() })),
  change("todo.done", z.object({ isDone: z.boolean() })),
  change("todo.remove", nothing),

  change("habit.add", newHabitSchema.omit({ id: true })),
  change("habit.change", changeHabitSchema),
  /** Done or not. */
  change("habit.tick", tickHabitSchema.extend({ day: daySchema })),
  /** One more or one less. */
  change("habit.tap", countHabitSchema.omit({ tapId: true }).extend({ day: daySchema })),
  change("habit.remove", nothing),

  change("entry.add", newEntrySchema.omit({ id: true })),
  change("entry.change", changeEntrySchema),
  change("entry.remove", nothing),
  /** A budget has no id of its own. Its `rowId` is the one of the person. */
  change("budget.set", setBudgetSchema.extend({ month: z.string().refine(isMonth, "Please choose a month.") })),
]);

export type Change = z.infer<typeof changeSchema>;
export type ChangeKind = Change["kind"];
export type ChangeOf<Kind extends ChangeKind> = Extract<Change, { kind: Kind }>;
/** What a page gives. The rest is added when it is written on the waiting list. */
export type NewChange = { [Kind in ChangeKind]: Pick<ChangeOf<Kind>, "kind" | "rowId" | "input"> }[ChangeKind];

/** Adds something new, so later changes with the same `rowId` need it. */
export const addsSomething = ({ kind }: Pick<Change, "kind">): boolean => kind.endsWith(".add");

/** The things that are not there when this change was refused. Later changes of them have to wait together with it. */
export const missingWithout = ({ kind, rowId }: Pick<Change, "kind" | "rowId">): string[] =>
  addsSomething({ kind }) ? [rowId] : kind === "todo.done" ? [nextIdOf(rowId)] : [];

/** If this change needs one of the `missing` things. What it would have made itself is then missing too. */
export function hasToWait(missing: Set<string>, change: Pick<Change, "kind" | "rowId">): boolean {
  if (!missing.has(change.rowId)) return false;
  for (const id of missingWithout(change)) missing.add(id);
  return true;
}

/**
 * A change can wait this long on a phone. The API refuses an older one with this code, because it cannot know for ever
 * what it has saved already.
 */
export const tooOld = "too_old";
export const longestWaitInDays = 60;
