import { helloSchema, siteUrl, type Hello } from "@life-pulse/shared";

// An empty value counts as not set, because GitHub Actions gives one to the build for phones.
const apiUrl = process.env.EXPO_PUBLIC_API_URL || siteUrl;

export async function fetchHello(): Promise<Hello> {
  const answer = await fetch(`${apiUrl}/api/hello`);
  if (!answer.ok) throw new Error(`The API answered with ${answer.status}`);
  return helloSchema.parse(await answer.json());
}
