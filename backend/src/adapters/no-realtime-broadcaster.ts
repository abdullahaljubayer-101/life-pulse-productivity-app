import type { ChannelPass, RealtimeBroadcaster } from "../ports/realtime-broadcaster.ts";

/** For a live site without the keys for live messages. Every message is still saved, and the apps ask for new ones. */
export class NoRealtimeBroadcaster implements RealtimeBroadcaster {
  readonly address = null;

  createPass(): Promise<ChannelPass> {
    return Promise.reject(new Error("There are no live channels"));
  }

  send(): Promise<void> {
    return Promise.resolve();
  }
}
