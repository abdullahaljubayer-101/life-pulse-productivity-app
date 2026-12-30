import type { Email, EmailSender } from "../../ports/email-sender.ts";

/** Sends nothing and remembers what it was asked to send. */
export class MemoryEmailSender implements EmailSender {
  readonly sent: Email[] = [];

  send(email: Email): Promise<void> {
    this.sent.push(email);
    return Promise.resolve();
  }
}
