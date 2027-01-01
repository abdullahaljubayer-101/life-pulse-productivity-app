import { randomUUID } from "node:crypto";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { RealtimeBroadcaster } from "../../src/ports/realtime-broadcaster.ts";

type Listener = (event: string, data: Record<string, unknown>) => void;

interface Opened {
  broadcaster: RealtimeBroadcaster;
  /** What an app does with its pass. Rejects when the service refuses it. */
  listen: (token: string, channel: string, listener: Listener) => Promise<() => void>;
}

export function describeRealtimeBroadcaster(name: string, open: () => Promise<Opened>) {
  describe(`${name} keeps the live message contract`, () => {
    let service: Opened;
    let channel: string;
    const person = randomUUID();
    beforeEach(async () => {
      service = await open();
      channel = `life-pulse:${randomUUID()}:key`;
    });

    it("sends to everybody on the channel, and to nobody else", async () => {
      const { broadcaster, listen } = service;
      const other = `life-pulse:${randomUUID()}:key`;
      const pass = await broadcaster.createPass(person, [channel], 60);
      const otherPass = await broadcaster.createPass(person, [other], 60);
      const [first, second, outsider] = [vi.fn(), vi.fn(), vi.fn()];
      await listen(pass.token, channel, first);
      await listen(pass.token, channel, second);
      await listen(otherPass.token, other, outsider);

      await broadcaster.send(channel, "message", { id: "1" });
      await vi.waitFor(() => expect(second).toHaveBeenCalledWith("message", { id: "1" }));
      await vi.waitFor(() => expect(first).toHaveBeenCalledWith("message", { id: "1" }));
      expect(outsider).not.toHaveBeenCalled();
    });

    it("refuses a pass on every other channel, and an invented pass", async () => {
      const { broadcaster, listen } = service;
      const { token, expiresAt } = await broadcaster.createPass(person, [channel], 60);
      expect(expiresAt.getTime()).toBeGreaterThan(Date.now());
      await expect(listen(token, `${channel}2`, vi.fn())).rejects.toThrow();
      await expect(listen("invented", channel, vi.fn())).rejects.toThrow();
    });

    it("does not mind when nobody listens", async () => {
      await expect(service.broadcaster.send(channel, "message", {})).resolves.toBeUndefined();
    });
  });
}
