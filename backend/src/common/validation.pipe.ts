import { Injectable, StandardSchemaValidationPipe, type ArgumentMetadata } from "@nestjs/common";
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

  override transform<Value>(value: Value, metadata: ArgumentMetadata): Promise<Value> {
    if (metadata.type !== "custom") refuseNullCharacters(value);
    return super.transform(value, metadata);
  }
}

/**
 * Postgres cannot save the character with the number 0 in a text. Nobody can type it, so only a program sends it. It is
 * refused here for every text at once, and no schema has to think of it.
 */
function refuseNullCharacters(value: unknown, path: string[] = []): void {
  if (typeof value === "string" && value.includes("\0")) {
    throw toAppError([{ path, message: "Please remove the character that nobody can see." }]);
  }
  // A photo comes as bytes and not as text.
  if (typeof value !== "object" || value === null || ArrayBuffer.isView(value)) return;
  for (const [name, part] of Object.entries(value)) refuseNullCharacters(part, [...path, name]);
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
