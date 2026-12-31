import type { z } from "zod";

/** What is wrong with single inputs, by their name. */
export type FieldErrors = Record<string, string>;

/** Checks inputs with the same rules as the API, so a mistake shows before anything is sent. */
export function checkInputs<T>(schema: z.ZodType<T>, inputs: unknown): { data: T } | { errors: FieldErrors } {
  const result = schema.safeParse(inputs);
  if (result.success) return { data: result.data };
  const errors: FieldErrors = {};
  // Only the first problem of each input. More at once would not help anybody.
  for (const { path, message } of result.error.issues) errors[String(path[0])] ??= message;
  return { errors };
}

/** Only what is new, so that saving a form does not take back what another device has changed in the meantime. */
export function changedParts<Input extends object>(before: Input, after: Input): Partial<Input> {
  const isNew = (name: string) => JSON.stringify(before[name as keyof Input]) !== JSON.stringify(after[name as keyof Input]);
  return Object.fromEntries(Object.entries(after).filter(([name]) => isNew(name))) as Partial<Input>;
}
