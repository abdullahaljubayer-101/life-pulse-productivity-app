import { describe, expect, it } from "vitest";
import { newId, newIdSchema } from "../src/index.ts";

describe("the id of a new thing", () => {
  it("is a UUID of version 7, which the database and the API take", () => {
    const now = new Date("2027-01-01T00:00:00Z").getTime();
    const id = newId(now);
    expect(id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-8[0-9a-f]{3}-[0-9a-f]{12}$/);
    expect(parseInt(id.replace("-", "").slice(0, 12), 16)).toBe(now);
    expect(newIdSchema.parse(id)).toBe(id);
  });

  it("is always another one", () => {
    expect(new Set(Array.from({ length: 1000 }, () => newId())).size).toBe(1000);
  });

  it("can be missing, because older phone apps do not send one", () => {
    expect(newIdSchema.parse(undefined)).toBeUndefined();
    expect(newIdSchema.safeParse("1").success).toBe(false);
  });
});
