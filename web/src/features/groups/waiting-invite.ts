// Somebody opens an invite link, and has to log in or sign up first. That can take several pages and an email, so the
// link waits in this tab until then.

const key = "life-pulse-invite";

export function keepInvite(code: string | null): void {
  try {
    if (code === null) sessionStorage.removeItem(key);
    else sessionStorage.setItem(key, code);
  } catch {
    // A browser can forbid this. Then the person opens the link once more.
  }
}

/** The page of the waiting link, once. */
export function takeInvitePage(): string | null {
  try {
    const code = sessionStorage.getItem(key);
    keepInvite(null);
    return code && `/join/${code}`;
  } catch {
    return null;
  }
}
