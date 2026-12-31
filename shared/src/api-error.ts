import { z } from "zod";
import { errorSchema, type ErrorCode } from "./errors.ts";

/** What went wrong with a request, in words that a person can read. */
export class ApiError extends Error {
  override readonly name = "ApiError";
  /** From the API, or `no_connection` when it was not reached at all. */
  readonly code: ErrorCode | "no_connection" | (string & {});
  readonly fields: Record<string, string>;

  constructor(code: ApiError["code"], message: string, fields: Record<string, string> = {}) {
    super(message);
    this.code = code;
    this.fields = fields;
  }
}

export const noConnection = () =>
  new ApiError("no_connection", "The server cannot be reached. Please check your internet and try again.");

/** Reads an answer of the API and checks it, so a wrong one is noticed here and not somewhere on a page. */
export async function readAnswer<T>(
  answer: { ok: boolean; json: () => Promise<unknown> },
  schema: z.ZodType<T>,
): Promise<T> {
  // An answer that is not JSON does not come from the API but from the server before it.
  const body = await answer.json().catch(() => undefined);
  if (answer.ok) {
    const result = schema.safeParse(body);
    if (result.success) return result.data;
  }
  const refused = errorSchema.safeParse(body);
  if (refused.success) throw new ApiError(refused.data.error.code, refused.data.error.message, refused.data.error.fields);
  throw new ApiError("internal_error", "The server has a problem. Please try again in a minute.");
}

/** For an answer without a body, like after something was deleted. */
export const nothingSchema = z.undefined();

/** Trying again by itself only helps when the server was not ready. A wrong input stays wrong. */
export function isWorthAnotherTry(triesSoFar: number, error: unknown): boolean {
  return triesSoFar < 1 && error instanceof ApiError && (error.code === "no_connection" || error.code === "unavailable");
}
