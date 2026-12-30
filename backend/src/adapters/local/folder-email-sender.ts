import { randomUUID } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { assertOneReceiver, type Email, type EmailSender } from "../../ports/email-sender.ts";

/**
 * Writes each email into a folder of this computer and not into a mailbox. So the sign-up can be tried without a mail
 * account: the code is in the newest file. The page of it opens in a browser.
 */
export class FolderEmailSender implements EmailSender {
  constructor(private readonly folder: string) {}

  check(): Promise<void> {
    return Promise.resolve();
  }

  async send(email: Email): Promise<void> {
    assertOneReceiver(email);
    await mkdir(this.folder, { recursive: true });
    const name = join(this.folder, `${new Date().toISOString().replaceAll(":", "-")}-${randomUUID().slice(0, 8)}`);
    await writeFile(`${name}.html`, email.html);
    await writeFile(`${name}.json`, JSON.stringify(email, null, 2));
  }
}
