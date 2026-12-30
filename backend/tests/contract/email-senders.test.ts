import { mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { simpleParser, type ParsedMail } from "mailparser";
import { SMTPServer } from "smtp-server";
import { expect, it, onTestFinished } from "vitest";
import { FolderEmailSender } from "../../src/adapters/local/folder-email-sender.ts";
import { SmtpEmailSender } from "../../src/adapters/smtp/smtp-email-sender.ts";
import type { Email } from "../../src/ports/email-sender.ts";
import { describeEmailSender } from "./email-sender.contract.ts";

const account = { user: "life-pulse@example.com", password: "app password" };

/** A small mail server in this process. So the test sends real SMTP and needs no mail account. */
async function startMailServer() {
  const mails: ParsedMail[] = [];
  const server = new SMTPServer({
    disabledCommands: ["STARTTLS"],
    onAuth({ username, password }, _session, done) {
      if (username === account.user && password === account.password) done(null, { user: username });
      else done(new Error("Wrong account"));
    },
    onData(stream, _session, done) {
      simpleParser(stream).then(
        (mail) => {
          mails.push(mail);
          done();
        },
        (error: Error) => done(error),
      );
    },
  });
  await new Promise<void>((resolve) => void server.listen(0, "127.0.0.1", resolve));
  onTestFinished(() => void server.close());
  const { port } = server.server.address() as AddressInfo;
  return { mails, options: { host: "127.0.0.1", port, secure: false, ...account } };
}

describeEmailSender("The sender for Gmail", async () => {
  const { mails, options } = await startMailServer();
  const toEmail = (mail: ParsedMail): Email => ({
    to: Array.isArray(mail.to) ? "" : (mail.to?.text ?? ""),
    subject: mail.subject ?? "",
    html: mail.html ? mail.html.trimEnd() : "",
    text: mail.text?.trimEnd() ?? "",
  });
  return { sender: new SmtpEmailSender(options), received: () => Promise.resolve(mails.map(toEmail)) };
});

describeEmailSender("The folder for emails", () => {
  const folder = mkdtempSync(join(tmpdir(), "emails-"));
  onTestFinished(() => rmSync(folder, { recursive: true }));
  const read = (name: string) => JSON.parse(readFileSync(join(folder, name), "utf8")) as Email;
  const received = () => Promise.resolve(readdirSync(folder).filter((name) => name.endsWith(".json")).map(read));
  return Promise.resolve({ sender: new FolderEmailSender(folder), received });
});

it("sends from the address of the app, and tells no address when the account is refused", async () => {
  const { mails, options } = await startMailServer();
  const email = { to: "nadia@example.com", subject: "Hello", text: "Hello", html: "<p>Hello</p>" };
  await new SmtpEmailSender(options).send(email);
  expect(mails[0]?.from?.value).toEqual([{ name: "Life Pulse", address: account.user }]);

  await expect(new SmtpEmailSender({ ...options, password: "wrong" }).send(email)).rejects.toThrow(
    "The email was not sent (EAUTH, answer 535)",
  );
});
