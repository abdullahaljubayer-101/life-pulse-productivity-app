import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import type { Database } from "../../../src/ports/database.ts";
import type { EmailCode } from "../../../src/ports/email-code-repository.ts";
import { minutesLater, noon } from "../../helpers/people.ts";

const aCode = (change: Partial<EmailCode> = {}): EmailCode => ({
  id: randomUUID(),
  purpose: "sign-up",
  email: "tisha@example.com",
  name: "Tisha",
  codeHash: "a".repeat(64),
  tries: 0,
  expiresAt: minutesLater(10),
  usedAt: null,
  ...change,
});

export function describeEmailCodes(database: () => Database) {
  describe("email codes", () => {
    const codes = () => database().repositories.emailCodes;
    const limits = { now: noon, maxTries: 3 };

    it("come back with each try, until there is none left", async () => {
      const code = aCode();
      await codes().create(code);
      expect(await codes().claimTry(code.id, "sign-up", limits)).toEqual({ ...code, tries: 1 });
      // Many answers at the same moment do not give more tries.
      const together = await Promise.all(Array.from({ length: 6 }, () => codes().claimTry(code.id, "sign-up", limits)));
      expect(together.filter((one) => one !== null)).toHaveLength(2);
    });

    it("are only for their purpose and their time", async () => {
      const code = aCode({ purpose: "reset", name: null });
      await codes().create(code);
      expect(await codes().claimTry(code.id, "sign-up", limits)).toBeNull();
      expect(await codes().claimTry(randomUUID(), "reset", limits)).toBeNull();
      expect(await codes().claimTry(code.id, "reset", { ...limits, now: minutesLater(10) })).toBeNull();
      expect(await codes().claimTry(code.id, "reset", limits)).not.toBeNull();
    });

    it("work once, also when two requests arrive together", async () => {
      const code = aCode();
      await codes().create(code);
      const uses = await Promise.all([codes().use(code.id, noon), codes().use(code.id, noon)]);
      expect(uses.sort()).toEqual([false, true]);
      expect(await codes().claimTry(code.id, "sign-up", limits)).toBeNull();
      expect(await codes().use(randomUUID(), noon)).toBe(false);
    });

    it("can get more time, and can be given back", async () => {
      const code = aCode();
      await codes().create(code);
      await codes().prolong(code.id, minutesLater(20));
      expect(await codes().use(code.id, minutesLater(15))).toBe(true);
      await codes().giveBack(code.id, minutesLater(30));
      expect(await codes().use(code.id, minutesLater(25))).toBe(true);
      expect(await codes().use(code.id, minutesLater(25))).toBe(false);
    });

    it("are cleaned up when they are too old", async () => {
      await codes().create(aCode({ expiresAt: noon }));
      const open = aCode();
      await codes().create(open);
      expect(await codes().removeExpired(noon)).toBe(1);
      expect(await codes().use(open.id, noon)).toBe(true);
    });
  });
}
