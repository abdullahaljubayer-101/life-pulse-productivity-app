export type PushTarget =
  | { kind: "expo"; address: string }
  | { kind: "web"; address: string; keys: { p256dh: string; auth: string } };

export interface PushMessage {
  title: string;
  body: string;
  /** The page of the app that opens when somebody taps the message. */
  path: string;
}

export interface PushSender {
  /** Returns the targets that do not exist any more, so they can be forgotten. */
  send(targets: PushTarget[], message: PushMessage): Promise<PushTarget[]>;
}
