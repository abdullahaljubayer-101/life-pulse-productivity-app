import { noConnection, ownSiteHeader, readAnswer } from "@life-pulse/shared";
import type { z } from "zod";

/** The API can need 3 seconds when it has to start first. After this time, something is really wrong. */
const longestWait = 20_000;
const longestUpload = 60_000;

/** Asks the API. The web app and the API share one address, so no host is needed here. */
export function getFromApi<T>(path: string, schema: z.ZodType<T>): Promise<T> {
  return request(path, schema, { signal: AbortSignal.timeout(longestWait) });
}

/** Changes something. `body` is sent as JSON, or as a form when it has a file. */
export function sendToApi<T>(
  method: "POST" | "PATCH" | "PUT" | "DELETE",
  path: string,
  schema: z.ZodType<T>,
  body?: object,
): Promise<T> {
  const hasFile = body instanceof FormData;
  return request(path, schema, {
    method,
    headers: { [ownSiteHeader]: "1", ...(body && !hasFile && { "Content-Type": "application/json" }) },
    body: hasFile ? body : body && JSON.stringify(body),
    signal: AbortSignal.timeout(hasFile ? longestUpload : longestWait),
  });
}

async function request<T>(path: string, schema: z.ZodType<T>, options: RequestInit): Promise<T> {
  const answer = await fetch(`/api${path}`, options).catch(() => {
    throw noConnection();
  });
  return readAnswer(answer, schema);
}
