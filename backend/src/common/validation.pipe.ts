import { Injectable, StandardSchemaValidationPipe } from "@nestjs/common";
import { AppError } from "./errors/app-error.ts";

type Issues = Parameters<StandardSchemaValidationPipe["exceptionFactory"]>[0];

/**
 * Checks every input that has a schema, like `@Body({ schema: signUpSchema })`, before the controller sees it.
 * The controller gets the result of the schema: without unknown fields, and with the right types.
 */
@Injectable()
export class ValidationPipe extends StandardSchemaValidationPipe {
  constructor() {
    super({ exceptionFactory: toAppError });
  }
}

function toAppError(issues: Issues): AppError {
  const fields: Record<string, string> = {};
  for (const { path = [], message } of issues) {
    const name = path.map((part) => String(typeof part === "object" ? part.key : part)).join(".");
    // The first message about an input is enough.
    fields[name || "request"] ??= message;
  }
  return new AppError("invalid_input", "Please check the marked fields.", { fields });
}
