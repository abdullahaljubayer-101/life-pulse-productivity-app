import { describe, expect, it } from "vitest";
import type { TimedTask, Timer } from "../../src/ports/timer.ts";

interface Opened {
  timer: Timer;
  /** The tasks that have come back until this time. */
  arrived: (until: Date) => Promise<TimedTask[]>;
}

export function describeTimer(name: string, open: () => Promise<Opened>) {
  describe(`${name} keeps the timer contract`, () => {
    it("brings each task back when its time has come, and not before", async () => {
      const { timer, arrived } = await open();
      const now = Date.now();
      const [soon, later] = [new Date(now + 1_000), new Date(now + 3_000)];
      await timer.runAt(later, { name: "end-call", id: "2" });
      await timer.runAt(soon, { name: "remind", id: "1" });

      expect(await arrived(new Date(now))).toEqual([]);
      expect(await arrived(soon)).toEqual([{ name: "remind", id: "1" }]);
      expect(await arrived(later)).toEqual([{ name: "end-call", id: "2" }]);
    });
  });
}
