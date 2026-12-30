export type CodePurpose = "sign-up" | "reset";

/** A code that was sent to a mailbox. The id goes to the device that asked, so nobody else can try to guess the code. */
export interface EmailCode {
  id: string;
  purpose: CodePurpose;
  email: string;
  /** Only a sign-up has one. */
  name: string | null;
  codeHash: string;
  tries: number;
  expiresAt: Date;
  usedAt: Date | null;
}

export interface EmailCodeRepository {
  create(code: EmailCode): Promise<void>;

  /**
   * Counts one try and returns the code. `null` when it is unknown, used, too old or has no try left.
   * Tries that arrive together are all counted, so nobody gets more of them by being fast.
   */
  claimTry(id: string, purpose: CodePurpose, limits: { now: Date; maxTries: number }): Promise<EmailCode | null>;

  /** Gives more time, for example to choose a password. */
  prolong(id: string, expiresAt: Date): Promise<void>;

  /** Marks the code as used. Returns `true` only for the first caller. */
  use(id: string, now: Date): Promise<boolean>;

  /** Makes a used code work again, when it has opened nothing. */
  giveBack(id: string, expiresAt: Date): Promise<void>;

  /** Returns how many were removed. */
  removeExpired(now: Date): Promise<number>;
}
