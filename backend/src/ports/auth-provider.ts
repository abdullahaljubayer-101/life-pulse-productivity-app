export interface Login {
  /** The id of this person at the login service. It never changes, and an email address can. */
  subject: string;
  email: string;
}

/**
 * Only proves who somebody is. Sessions and codes are our own, because the login list is shared with my other apps.
 * Emails are compared without upper and lower case.
 */
export interface AuthProvider {
  findLogin(email: string): Promise<Login | null>;

  /** Makes a login that is already confirmed. Returns `null` when the email has one, and changes nothing then. */
  createLogin(email: string, password: string): Promise<Login | null>;

  /** Returns `null` for a wrong password and for an unknown email, without telling which one it was. */
  checkPassword(email: string, password: string): Promise<Login | null>;

  /** Counts for all my apps, because they share the login. */
  setPassword(subject: string, password: string): Promise<void>;
}
