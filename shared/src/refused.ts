import { ApiError } from "./api-error.ts";
import type { ErrorCode } from "./errors.ts";

/** A rule says no. The API answers with it, and the phone app shows the same sentence without asking the API. */
export const refused = (code: ErrorCode, message: string): ApiError => new ApiError(code, message);
/** The same for one input, so the sentence stands below it. */
export const refusedInput = (field: string, message: string): ApiError => new ApiError("invalid_input", message, { [field]: message });
