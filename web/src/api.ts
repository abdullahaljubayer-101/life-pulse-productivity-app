import { helloSchema, type Hello } from "@life-pulse/shared";

/** The web app and the API share one address, so no host is needed here. */
export async function fetchHello(): Promise<Hello> {
  const answer = await fetch("/api/hello");
  if (!answer.ok) throw new Error(`The API answered with ${answer.status}`);
  return helloSchema.parse(await answer.json());
}
