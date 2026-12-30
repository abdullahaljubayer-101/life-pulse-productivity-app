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

    it.each([
      { to: "nadia@example.com\nBcc: other@example.com", subject: "Hello" },
      { to: "nadia@example.com, other@example.com", subject: "Hello" },
      { to: "nadia@example.com", subject: "Hello\r\nBcc: other@example.com" },
      { to: "nadia", subject: "Hello" },
    ])("refuses what could reach somebody else: $to, $subject", async (unsafe) => {
      const { sender, received } = await open();
      await expect(sender.send({ ...unsafe, html: "<p>Hello</p>", text: "Hello" })).rejects.toThrow();
      expect(await received()).toEqual([]);
    });
  });
}
