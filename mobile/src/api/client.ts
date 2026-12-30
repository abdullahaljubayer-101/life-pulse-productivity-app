import { appVersionHeader, noConnection, readAnswer, siteUrl } from "@life-pulse/shared";
import type { z } from "zod";
import { appVersion } from "../version.ts";

// An empty value counts as not set, because GitHub Actions gives one to the build for phones.
const apiUrl = process.env.EXPO_PUBLIC_API_URL || siteUrl;

/** The API can need 3 seconds when it has to start first. After this time, something is really wrong. */
const longestWait = 20_000;

/** Asks the API. It tells its version each time, so the API can answer that this app is too old. */
export async function getFromApi<T>(path: string, schema: z.ZodType<T>): Promise<T> {
  const stop = new AbortController();
  const clock = setTimeout(() => stop.abort(), longestWait);
  try {
    const answer = await fetch(`${apiUrl}/api${path}`, {
      headers: { [appVersionHeader]: appVersion },
      signal: stop.signal,
    }).catch(() => {
      throw noConnection();
    });
    return await readAnswer(answer, schema);
  } finally {
    clearTimeout(clock);
  }
}
