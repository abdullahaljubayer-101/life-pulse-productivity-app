export interface ChannelPass {
  /** What the app shows to the realtime service. */
  token: string;
  expiresAt: Date;
}

export interface RealtimeBroadcaster {
  /** Lets somebody listen on exactly these channels for this time. It gives no right to send. */
  createPass(channels: string[], seconds: number): Promise<ChannelPass>;

  /** Sends to everybody who listens on the channel now. Nobody listening is fine. */
  send(channel: string, event: string, data: Record<string, unknown>): Promise<void>;
}
