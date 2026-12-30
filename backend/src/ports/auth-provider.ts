export interface Login {
  /** The id of this person at the login service. It never changes, and an email address can. */
  subject: string;
  email: string;
}

/**
 * Only proves who somebody is. Sessions and codes are our own, because the login list is shared with my other apps.
 * Emails are compared without upper and lower case.
 *
 * A login whose email was never confirmed counts as none: nobody can sign in with it, and whoever proves the email later
 * gets it with a new password.
 */
export interface AuthProvider {
  /** Rejects when this service cannot be used at all, for example because its settings are missing. */
  check(): Promise<void>;

  findLogin(email: string): Promise<Login | null>;

  /**
   * Makes a login that works at once. Only call it when the person has proved that they can read the mailbox.
   * Returns `null` when the email has one, and changes nothing then. Can throw `PasswordRefused`.
   */
  createLogin(email: string, password: string): Promise<Login | null>;

  /** Returns `null` for a wrong password and for an unknown email, without telling which one it was. */
  checkPassword(email: string, password: string): Promise<Login | null>;

  /** Counts for all my apps, because they share the login. Can throw `PasswordRefused`. */
  setPassword(subject: string, password: string): Promise<void>;
}

/** The login service has its own rules for passwords, and this one breaks them. */
export class PasswordRefused extends Error {
  override readonly name = "PasswordRefused";
}
