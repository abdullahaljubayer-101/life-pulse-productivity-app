/** The phone app sends its version with each request, because people can have an old one for a long time. */
export const appVersionHeader = "X-App-Version";

/** Whether version `a` came before `b`, like "0.9.2" before "0.10.0". Anything that is not a version came before none. */
export function isOlderVersion(a: string, b: string): boolean {
  const [first, second] = [partsOf(a), partsOf(b)];
  if (!first || !second) return false;
  const different = first.findIndex((part, place) => part !== second[place]);
  return different !== -1 && first[different]! < second[different]!;
}

function partsOf(version: string): number[] | undefined {
  return /^\d{1,6}\.\d{1,6}\.\d{1,6}$/.test(version) ? version.split(".").map(Number) : undefined;
}
