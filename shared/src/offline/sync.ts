import { z } from "zod";
import { rowSchemas } from "./rows.ts";

/** So that one request stays small, also on a slow connection. */
export const mostChangesAtOnce = 100;

/**
 * Sends what has waited and asks for what is new. The changes are not checked here but one by one, so a single one that
 * is wrong does not hold up the others.
 */
export const syncQuestionSchema = z.object({
  /** What the clock of the phone says now. So the API knows how wrong it is, and corrects the time of every change. */
  sentAt: z.iso.datetime(),
  /** How far the phone is: the `cursor` of the last answer. `null` for a phone that has nothing yet. */
  cursor: z.string().max(200).nullable(),
  changes: z.array(z.looseObject({ id: z.uuid() })).max(mostChangesAtOnce).default([]),
});

export const changeResultSchema = z.object({
  id: z.uuid(),
  /**
   * - `saved`: it counts, now or already since an earlier request. Also when somebody has changed the same part later.
   * - `refused`: it will never work like this, and `message` says why in words for the person.
   * - `failed`: the API has a problem. It can work later. Every change after it was not looked at.
   */
  result: z.enum(["saved", "refused", "failed"]),
  code: z.string().optional(),
  message: z.string().optional(),
});

export const syncAnswerSchema = z.object({
  /** The clock of the API. */
  now: z.iso.datetime(),
  /** In the order in which they came. One that is missing was not looked at. */
  results: z.array(changeResultSchema),
  /** The rows are everything that the person has. What the phone has besides them is old. */
  isWhole: z.boolean(),
  /** What is new or was changed since the cursor. */
  rows: z.object({
    categories: z.array(rowSchemas.categories),
    projects: z.array(rowSchemas.projects),
    todos: z.array(rowSchemas.todos),
    habits: z.array(rowSchemas.habits),
    habitDays: z.array(rowSchemas.habitDays),
    entries: z.array(rowSchemas.entries),
    budgets: z.array(rowSchemas.budgets),
  }),
  /** What is gone. A later version can have kinds that an older app does not know. */
  deleted: z.array(z.object({ kind: z.string(), key: z.string() })),
  cursor: z.string(),
  /** There is more. The phone asks again with this cursor, and without changes. */
  hasMore: z.boolean(),
});

export type SyncQuestion = z.infer<typeof syncQuestionSchema>;
export type SyncAnswer = z.infer<typeof syncAnswerSchema>;
export type ChangeResult = z.infer<typeof changeResultSchema>;
