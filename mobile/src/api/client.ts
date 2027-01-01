import { appVersionHeader, deviceHeader, noConnection, readAnswer, siteUrl } from "@life-pulse/shared";
import type { z } from "zod";
import { safeStore } from "../features/session/safe-store.ts";
import { appVersion } from "../version.ts";

// An empty value counts as not set, because GitHub Actions gives one to the build for phones.
const apiUrl = process.env.EXPO_PUBLIC_API_URL || siteUrl;

/** The API can need 3 seconds when it has to start first. After this time, something is really wrong. */
const longestWait = 20_000;
const longestUpload = 60_000;

/** Asks the API. */
export function getFromApi<T>(path: string, schema: z.ZodType<T>): Promise<T> {
  return request("GET", path, schema);
}

interface SendOptions {
  /** The key of somebody who is maybe not the one who is logged in by the time of the answer. */
  session?: string;
  longestWait?: number;
}

/** Changes something. `body` is sent as JSON, or as a form when it has a file. */
export function sendToApi<T>(
  method: "POST" | "PATCH" | "PUT" | "DELETE",
  path: string,
  schema: z.ZodType<T>,
  body?: object,
  options?: SendOptions,
): Promise<T> {
  return request(method, path, schema, body, options);
}

/** For a part of the app that asks in every way, and always for the same person. */
export const askTheApi = request;

async function request<T>(method: string, path: string, schema: z.ZodType<T>, body?: object, options: SendOptions = {}): Promise<T> {
  const hasFile = body instanceof FormData;
  const session = options.session ?? safeStore.read("session");
  const stop = new AbortController();
  const clock = setTimeout(() => stop.abort(), options.longestWait ?? (hasFile ? longestUpload : longestWait));
  try {
    const answer = await fetch(`${apiUrl}/api${path}`, {
      method,
      headers: { ...whoAsks(session), ...(body && !hasFile && { "Content-Type": "application/json" }) },
      body: hasFile ? body : body && JSON.stringify(body),
      signal: stop.signal,
    }).catch(() => {
      throw noConnection();
    });
    // No answer for the person before may end the login of the one after.
    if (!options.session && session !== safeStore.read("session")) throw noConnection();
    return await readAnswer(answer, schema);
  } finally {
    clearTimeout(clock);
  }
}

/** The version, so the API can answer that this app is too old, and what shows who this is. */
function whoAsks(session: string | null): Record<string, string> {
  const device = safeStore.read("device");
  return {
    [appVersionHeader]: appVersion,
    ...(session && { Authorization: `Bearer ${session}` }),
    ...(device && { [deviceHeader]: device }),
  };
}
