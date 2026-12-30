import { assertOneReceiver, type Email, type EmailSender } from "../../ports/email-sender.ts";

/** Sends nothing and remembers what it was asked to send. For tests. */
export class MemoryEmailSender implements EmailSender {
  readonly sent: Email[] = [];

  check(): Promise<void> {
    return Promise.resolve();
  }

  async send(email: Email): Promise<void> {
    assertOneReceiver(email);
    this.sent.push(email);
    return Promise.resolve();
  }
}
