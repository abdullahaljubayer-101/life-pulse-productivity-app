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
