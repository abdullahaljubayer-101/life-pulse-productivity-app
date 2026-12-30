import { randomUUID } from "node:crypto";
import { beforeEach, describe, expect, it } from "vitest";
import type { CallProvider } from "../../src/ports/call-provider.ts";

interface Webhook {
  body: string;
  signature: string;
}

interface Opened {
  calls: CallProvider;
  /** What an app does with its pass, and the message that the call server then sends to the API. */
  join: (token: string) => Promise<Webhook>;
  leave: (token: string) => Promise<Webhook>;
}

export function describeCallProvider(name: string, open: () => Promise<Opened>) {
  describe(`${name} keeps the call contract`, () => {
    let service: Opened;
    let room: string;
    beforeEach(async () => {
      service = await open();
      room = `test-${randomUUID()}`;
    });
    const passFor = (id: string) => service.calls.createPass(room, { id, name: id }, 60);

    it("tells who joined and who left", async () => {
      const { calls, join, leave } = service;
      await calls.openRoom(room, 2);
      const { token } = await passFor("nadia");
      const [joined, left] = [await join(token), await leave(token)];
      expect(await calls.readWebhook(joined.body, joined.signature)).toMatchObject({ kind: "joined", room, personId: "nadia" });
      expect(await calls.readWebhook(left.body, left.signature)).toMatchObject({ kind: "left", room, personId: "nadia" });
    });

    it("does not believe a message with a wrong signature", async () => {
      const { calls, join } = service;
      await calls.openRoom(room, 2);
      const { body, signature } = await join((await passFor("nadia")).token);
      expect(await calls.readWebhook(body.replace("nadia", "rafi"), signature)).toBeNull();
      expect(await calls.readWebhook(body, "invented")).toBeNull();
    });

    it("lets in only as many people as allowed, also when the room is opened again", async () => {
      const { calls, join } = service;
      await calls.openRoom(room, 1);
      await calls.openRoom(room, 5);
      await join((await passFor("nadia")).token);
      await expect(join((await passFor("rafi")).token)).rejects.toThrow();
    });

    it("lets nobody into a closed room, and closing twice does no harm", async () => {
      const { calls, join } = service;
      await calls.openRoom(room, 2);
      const { token } = await passFor("nadia");
      await calls.closeRoom(room);
      await calls.closeRoom(room);
      await expect(join(token)).rejects.toThrow();
    });
  });
}
