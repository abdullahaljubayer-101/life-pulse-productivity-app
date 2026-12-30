import { describe, expect, it } from "vitest";
import type { PushMessage, PushSender, PushTarget } from "../../src/ports/push-sender.ts";

interface Opened {
  push: PushSender;
  /** A target that gets messages, and one whose app is gone. */
  targets: { good: PushTarget; gone: PushTarget };
  received: () => Promise<{ target: PushTarget; message: PushMessage }[]>;
}

export function describePushSender(name: string, open: () => Promise<Opened>) {
  describe(`${name} keeps the push contract`, () => {
    it("sends to those who can get it, and names those who are gone", async () => {
      const { push, targets, received } = await open();
      const message = { title: "Rafi", body: "I found a bus", path: "/groups/1" };
      expect(await push.send([targets.good, targets.gone], message)).toEqual([targets.gone]);
      expect(await received()).toEqual([{ target: targets.good, message }]);
    });

    it("does nothing for nobody", async () => {
      const { push, received } = await open();
      expect(await push.send([], { title: "a", body: "b", path: "/" })).toEqual([]);
      expect(await received()).toEqual([]);
    });
  });
}
