import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { Database } from "../../src/ports/database.ts";
import { describeEmailCodes } from "./repositories/email-codes.contract.ts";
import { describeFiles } from "./repositories/files.contract.ts";
import { describeBlocks } from "./repositories/blocks.contract.ts";
import { describeGroups } from "./repositories/groups.contract.ts";
import { describeHabits } from "./repositories/habits.contract.ts";
import { describeMessages } from "./repositories/messages.contract.ts";
import { describeMoney } from "./repositories/money.contract.ts";
import { describePeople } from "./repositories/people.contract.ts";
import { describeSentAgain } from "./repositories/sent-again.contract.ts";
import { describeSessions } from "./repositories/sessions.contract.ts";
import { describeSync } from "./repositories/sync.contract.ts";
import { describeTaskRuns } from "./repositories/task-runs.contract.ts";
import { describeTodos } from "./repositories/todos.contract.ts";
import { describeVisits } from "./repositories/visits.contract.ts";

const noon = new Date("2027-01-10T12:00:00.000Z");
const later = new Date("2027-01-10T12:01:00.000Z");
const muchLater = new Date("2027-01-10T13:00:00.000Z");
const window = { bucket: "a", windowStart: noon, expiresAt: later };

/** What every database adapter must do. `open` gives an empty database, ready to use. */
export function describeDatabase(name: string, open: () => Promise<Database>) {
  describe(`${name} keeps the database contract`, () => {
    let database: Database;
    beforeEach(async () => {
      database = await open();
    });
    afterEach(() => database.close());

    it("answers the health check", async () => {
      await expect(database.check()).resolves.toBeUndefined();
    });

    it("knows how much room its tables need", async () => {
      expect(await database.size()).toBeGreaterThanOrEqual(database.kind === "postgres" ? 100_000 : 0);
    });

    describe("transactions", () => {
      it("save everything and return the result", async () => {
        const hits = await database.transaction(async ({ rateLimits }) => {
          await rateLimits.hit(window);
          return rateLimits.hit(window);
        });
        expect(hits).toBe(2);
        expect(await database.repositories.rateLimits.hit(window)).toBe(3);
      });

      it("save nothing when a step fails, and pass the error on", async () => {
        const failing = database.transaction(async ({ rateLimits }) => {
          await rateLimits.hit(window);
          throw new Error("stop here");
        });
        await expect(failing).rejects.toThrow("stop here");
        expect(await database.repositories.rateLimits.hit(window)).toBe(1);
      });
    });

    describe("rate limits", () => {
      it("count several at once, but only when all of them fit", async () => {
        const { rateLimits } = database.repositories;
        const tries = [await rateLimits.hitIfRoom(window, 6, 10), await rateLimits.hitIfRoom(window, 5, 10), await rateLimits.hitIfRoom(window, 4, 10), await rateLimits.hitIfRoom(window, 0, 10), await rateLimits.hitIfRoom(window, 1, 10)];
        expect(tries).toEqual([true, false, true, true, false]);
        expect(await rateLimits.hitIfRoom({ ...window, bucket: "b" }, 11, 10)).toBe(false);
        const together = await Promise.all(Array.from({ length: 8 }, () => rateLimits.hitIfRoom({ ...window, bucket: "c" }, 3, 10)));
        expect(together.filter(Boolean)).toHaveLength(3);
      });

      it("count each window on its own", async () => {
        const { rateLimits } = database.repositories;
        expect(await rateLimits.hit(window)).toBe(1);
        expect(await rateLimits.hit(window)).toBe(2);
        expect(await rateLimits.hit({ ...window, bucket: "b" })).toBe(1);
        expect(await rateLimits.hit({ ...window, windowStart: later })).toBe(1);
      });

      it("count hits that arrive together", async () => {
        const { rateLimits } = database.repositories;
        const hits = await Promise.all(Array.from({ length: 20 }, () => rateLimits.hit(window)));
        expect(hits.sort((a, b) => a - b)).toEqual(Array.from({ length: 20 }, (_, index) => index + 1));
      });

      it("forget only what has ended", async () => {
        const { rateLimits } = database.repositories;
        await rateLimits.hit(window);
        await rateLimits.hit({ ...window, bucket: "b", expiresAt: muchLater });
        expect(await rateLimits.deleteExpired(later)).toBe(1);
        expect(await rateLimits.hit(window)).toBe(1);
        expect(await rateLimits.hit({ ...window, bucket: "b" })).toBe(2);
      });
    });

    const current = () => database;
    describePeople(current);
    describeSessions(current);
    describeEmailCodes(current);
    describeVisits(current);
    describeFiles(current);
    describeTaskRuns(current);
    describeTodos(current);
    describeHabits(current);
    describeMoney(current);
    describeGroups(current);
    describeMessages(current);
    describeBlocks(current);
    describeSync(current);
    describeSentAgain(current);
  });
}
