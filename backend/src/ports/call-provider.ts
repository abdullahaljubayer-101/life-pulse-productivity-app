export interface CallPerson {
  id: string;
  name: string;
}

export interface CallPass {
  /** The address of the call server for the app. */
  url: string;
  token: string;
  expiresAt: Date;
}

export type CallEvent =
  | { kind: "joined" | "left"; room: string; personId: string; at: Date }
  | { kind: "closed"; room: string; at: Date };

export interface CallProvider {
  /** Opens a room with a limit that the call server itself enforces. Opening it twice changes nothing. */
  openRoom(room: string, maxPeople: number): Promise<void>;

  /** Lets one person into one room. The time only limits joining, not the call. */
  createPass(room: string, person: CallPerson, seconds: number): Promise<CallPass>;

  /** Ends the call for everybody. A room that is already closed is fine. */
  closeRoom(room: string): Promise<void>;

  /** Reads a message of the call server. `null` when the signature is wrong or the message is about something else. */
  readWebhook(body: string, signature: string): Promise<CallEvent | null>;
}
