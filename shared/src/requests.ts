/**
 * The web app sends this header with everything that changes something. A form on another site cannot send it, and a
 * script there may not. Together with the cookie rules, nobody can act in the name of somebody who is signed in.
 */
export const ownSiteHeader = "X-Life-Pulse";

/** The phone app shows that somebody has signed in on this phone before, see `deviceToken`. */
export const deviceHeader = "X-Device";
