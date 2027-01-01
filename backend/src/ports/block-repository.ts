import type { Blocked } from "@life-pulse/shared";

/** Who does not want to read whom, and which messages were reported. */
export interface BlockRepository {
  /** With the name that each one has now. The newest one is first. */
  list(userId: string): Promise<Blocked[]>;
  /** Again changes nothing. */
  add(userId: string, blockedId: string, now: Date): Promise<void>;
  remove(userId: string, blockedId: string): Promise<void>;
  /** Somebody who is in a group of this person, or has written there before. */
  hasMet(userId: string, otherId: string): Promise<boolean>;

  /** `false` when this person has reported this message before. */
  addReport(userId: string, messageId: string, now: Date): Promise<boolean>;
  /** When the email could not be sent, so the person can try again. */
  takeBackReport(userId: string, messageId: string): Promise<void>;
}
