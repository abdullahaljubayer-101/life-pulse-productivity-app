import { expect, it } from "vitest";
import { limits } from "../../src/limits/limits.ts";

// Two limits with one name would count together, and nobody would notice.
it("every limit has a name of its own", () => {
  const names = Object.values(limits).map(({ name }) => name);
  expect(new Set(names).size).toBe(names.length);
});
