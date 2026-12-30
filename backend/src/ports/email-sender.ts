export interface Email {
  to: string;
  subject: string;
  html: string;
  /** The same content for programs that show no HTML. */
  text: string;
}

export interface EmailSender {
  /** Rejects when no email can be sent at all, for example because the settings are missing. Sends nothing. */
  check(): Promise<void>;

  /** Resolves when the mail server has taken the email. Rejects when it has not. */
  send(email: Email): Promise<void>;
}

/** A line break in the address or the subject could add more receivers to an email. Every adapter calls this first. */
export function assertOneReceiver({ to, subject }: Email): void {
  if (!/^[^\s,;<>"]+@[^\s,;<>"]+$/.test(to) || /[\r\n]/.test(subject)) throw new Error("This email could reach somebody else");
}
