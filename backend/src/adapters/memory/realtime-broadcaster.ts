import { randomUUID } from "node:crypto";
import type { ChannelPass, RealtimeBroadcaster } from "../../ports/realtime-broadcaster.ts";

type Listener = (event: string, data: Record<string, unknown>) => void;

/** Channels inside this process. `listen` plays the part of an app that shows its pass. */
export class MemoryRealtimeBroadcaster implements RealtimeBroadcaster {
  private readonly passes = new Map<string, { channels: string[]; expiresAt: Date }>();
  private readonly listeners = new Map<string, Set<Listener>>();

  /** No browser can connect to the memory of this process, so only tests give an address. */
  constructor(readonly address: RealtimeBroadcaster["address"] = null) {}

  createPass(_personId: string, channels: string[], seconds: number): Promise<ChannelPass> {
    const token = randomUUID();
    const expiresAt = new Date(Date.now() + seconds * 1000);
    this.passes.set(token, { channels: [...channels], expiresAt });
    return Promise.resolve({ token, expiresAt });
  }

  send(channel: string, event: string, data: Record<string, unknown>): Promise<void> {
    for (const listener of this.listeners.get(channel) ?? []) listener(event, structuredClone(data));
    return Promise.resolve();
  }

  /** Rejects when the pass is not good for this channel, or not any more. Returns how to stop listening. */
  listen(token: string, channel: string, listener: Listener): Promise<() => void> {
    const pass = this.passes.get(token);
    if (!pass || pass.expiresAt.getTime() <= Date.now() || !pass.channels.includes(channel)) {
      return Promise.reject(new Error("This pass is not for this channel"));
    }
    const listeners = this.listeners.get(channel) ?? new Set();
    this.listeners.set(channel, listeners.add(listener));
    return Promise.resolve(() => void listeners.delete(listener));
  }
}
