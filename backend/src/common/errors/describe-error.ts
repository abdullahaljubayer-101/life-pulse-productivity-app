/**
 * Describes an error for the log.
 * Messages of the database can repeat what a person typed, so only their code and the place in our code are kept.
 */
export function describeError(error: unknown): Record<string, unknown> {
  if (!(error instanceof Error)) return { name: "NotAnError", type: typeof error };

  const place = error.stack?.split("\n").filter((line) => line.trimStart().startsWith("at ")) ?? [];
  const isFromDatabase = "severity" in error;
  return {
    name: error.name,
    ...("code" in error && { code: error.code }),
    ...(!isFromDatabase && { message: error.message }),
    stack: place.map((line) => line.trim()),
    ...(error.cause !== undefined && { cause: describeError(error.cause) }),
  };
}
