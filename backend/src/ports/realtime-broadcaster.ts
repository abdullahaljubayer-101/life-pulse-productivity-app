export interface ChannelPass {
  /** What the app shows to the realtime service. */
  token: string;
  expiresAt: Date;
}

export interface RealtimeBroadcaster {
  /**
   * Where the apps connect, with a key that is not a secret. `null` when there is no such service. The chat works then
   * too, and asks for new messages from time to time.
   */
  readonly address: { url: string; key: string } | null;

  /** Lets one person listen on exactly these channels for this time. It gives no right to send. */
  createPass(personId: string, channels: string[], seconds: number): Promise<ChannelPass>;

  /** Sends to everybody who listens on the channel now. Nobody listening is fine. */
  send(channel: string, event: string, data: Record<string, unknown>): Promise<void>;
}
