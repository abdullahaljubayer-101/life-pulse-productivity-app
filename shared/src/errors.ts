import { z } from "zod";

/** Every reason for a refused request. The apps decide by the code what to do, and show the message as it is. */
export type ErrorCode =
  | "invalid_input"
  /** The email or the password is wrong, without saying which one. */
  | "wrong_credentials"
  | "wrong_code"
  /** Nobody is signed in, or the session is over. */
  | "not_signed_in"
  | "not_allowed"
  /** A demo visitor cannot do this. The message says why. */
  | "demo_limited"
  | "demo_full"
  | "not_found"
  | "too_large"
  | "too_many_requests"
  | "update_required"
  | "unavailable"
  | "internal_error";

/**
 * The answer of the API to every request that did not work.
 * The code is any text here, so an older app still understands an answer with a code that is newer than itself.
 */
export const errorSchema = z.object({
  error: z.object({
    code: z.string(),
    message: z.string(),
    /** What is wrong with single inputs, by their name. */
    fields: z.record(z.string(), z.string()),
    /** Finds the line in the log that belongs to this answer. */
    requestId: z.string(),
  }),
});

export type ErrorAnswer = z.infer<typeof errorSchema>;
