import { Catch, HttpException, Logger, type ArgumentsHost, type ExceptionFilter } from "@nestjs/common";
import { ApiError, type ErrorAnswer, type ErrorCode } from "@life-pulse/shared";
import type { Response } from "express";
import { requestIdOf } from "../request/request-id.middleware.ts";
import { AppError } from "./app-error.ts";
import { describeError } from "./describe-error.ts";

/** Turns every error into the one error format. Nobody outside sees a stack trace or a message of the database. */
@Catch()
export class ErrorFilter implements ExceptionFilter {
  private readonly logger = new Logger(ErrorFilter.name);

  catch(error: unknown, host: ArgumentsHost): void {
    const response = host.switchToHttp().getResponse<Response>();
    const requestId = requestIdOf(response);
    const { status, code, message, fields, retryAfterSeconds } = toAppError(error);

    if (status >= 500) this.logger.error({ message: "Request failed", requestId, error: describeError(error) });
    if (response.headersSent) {
      response.end();
      return;
    }
    if (retryAfterSeconds !== undefined) response.setHeader("Retry-After", retryAfterSeconds);
    response.status(status).json({ error: { code, message, fields, requestId } } satisfies ErrorAnswer);
  }
}

function toAppError(error: unknown): AppError {
  if (error instanceof AppError) return error;
  // From a rule that the phone app knows too.
  if (error instanceof ApiError) return new AppError(error.code as ErrorCode, error.message, { fields: error.fields });
  switch (statusOf(error)) {
    case 400:
      return new AppError("invalid_input", "The request cannot be read.");
    case 404:
      return new AppError("not_found", "This address does not exist.");
    case 413:
      return new AppError("too_large", "This is too large to send.");
    default:
      return new AppError("internal_error", "Something went wrong on our side. Please try again.");
  }
}

/** The status of an error that comes from NestJS itself, or from Express when it could not read the request. */
function statusOf(error: unknown): number | undefined {
  if (error instanceof HttpException) return error.getStatus();
  const isFromExpress = error instanceof Error && "status" in error && "expose" in error && error.expose === true;
  return isFromExpress ? Number(error.status) : undefined;
}
