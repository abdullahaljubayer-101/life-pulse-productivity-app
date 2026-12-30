import { describe, expect, it } from "vitest";
import type { Email, EmailSender } from "../../src/ports/email-sender.ts";

interface Opened {
  sender: EmailSender;
  /** The emails that have arrived. */
  received: () => Promise<Email[]>;
}

export function describeEmailSender(name: string, open: () => Promise<Opened>) {
  describe(`${name} keeps the email contract`, () => {
    it("sends the email as it is, with letters of every language", async () => {
      const { sender, received } = await open();
      const email = {
        to: "nadia@example.com",
        subject: "Your code: 123456 ✓",
        html: "<p>আপনার কোড 123456</p>",
        text: "আপনার কোড 123456",
      };
      await sender.send(email);
      expect(await received()).toEqual([email]);
    });
  });
}
