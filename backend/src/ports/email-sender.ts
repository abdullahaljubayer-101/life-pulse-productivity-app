export interface Email {
  to: string;
  subject: string;
  html: string;
  /** The same content for programs that show no HTML. */
  text: string;
}

export interface EmailSender {
  /** Resolves when the mail server has taken the email. Rejects when it has not. */
  send(email: Email): Promise<void>;
}
