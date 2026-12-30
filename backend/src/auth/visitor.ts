/** What we know about somebody who is not signed in yet. */
export interface Visitor {
  /** The address, or the network of an IPv6 address. */
  network: string;
  /** From a sign-in on this device before. */
  deviceToken: string | null;
}
