import { noConnection, readAnswer } from "@life-pulse/shared";
import type { z } from "zod";

/** The API can need 3 seconds when it has to start first. After this time, something is really wrong. */
const longestWait = 20_000;

/** Asks the API. The web app and the API share one address, so no host is needed here. */
export async function getFromApi<T>(path: string, schema: z.ZodType<T>): Promise<T> {
  const answer = await fetch(`/api${path}`, { signal: AbortSignal.timeout(longestWait) }).catch(() => {
    throw noConnection();
  });
  return readAnswer(answer, schema);
}
