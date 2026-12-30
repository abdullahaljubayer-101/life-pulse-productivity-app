import type { ErrorCode } from "@life-pulse/shared";

const statusByCode: Record<ErrorCode, number> = {
  invalid_input: 400,
  wrong_credentials: 400,
  wrong_code: 400,
  not_signed_in: 401,
  not_allowed: 403,
  demo_limited: 403,
  not_found: 404,
  too_large: 413,
  update_required: 426,
  too_many_requests: 429,
  demo_full: 429,
  internal_error: 500,
  unavailable: 503,
};

interface AppErrorOptions {
  fields?: Record<string, string>;
  retryAfterSeconds?: number;
  cause?: unknown;
}

/** An error that the person may see. Every other error is answered as `internal_error`, without details. */
export class AppError extends Error {
  override readonly name = "AppError";
  readonly status: number;
  readonly fields: Record<string, string>;
  readonly retryAfterSeconds: number | undefined;

  constructor(
    readonly code: ErrorCode,
    message: string,
    { fields = {}, retryAfterSeconds, cause }: AppErrorOptions = {},
  ) {
    super(message, { cause });
    this.status = statusByCode[code];
    this.fields = fields;
    this.retryAfterSeconds = retryAfterSeconds;
  }
}

/** For one input that only the service can check. */
export const fieldError = (field: string, message: string) =>
  new AppError("invalid_input", message, { fields: { [field]: message } });
