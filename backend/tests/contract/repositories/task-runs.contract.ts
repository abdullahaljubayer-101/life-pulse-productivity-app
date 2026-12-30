import { expect, it } from "vitest";
import type { Database } from "../../../src/ports/database.ts";
import { minutesLater, noon } from "../../helpers/people.ts";

export function describeTaskRuns(database: () => Database) {
  it("tasks run once for each key, and again when they stopped in the middle", async () => {
    const { taskRuns } = database().repositories;
    expect(await taskRuns.start("nightly", "2027-01-10", noon)).toBe(true);
    expect(await taskRuns.start("nightly", "2027-01-10", minutesLater(1))).toBe(true);
    await taskRuns.finish("nightly", "2027-01-10", minutesLater(2));
    expect(await taskRuns.start("nightly", "2027-01-10", minutesLater(3))).toBe(false);
    expect(await taskRuns.start("nightly", "2027-01-11", minutesLater(3))).toBe(true);
    expect(await taskRuns.start("weekly", "2027-01-10", minutesLater(3))).toBe(true);
  });
}
