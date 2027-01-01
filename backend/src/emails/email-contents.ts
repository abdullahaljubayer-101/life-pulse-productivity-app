import type { EmailPreview } from "@life-pulse/shared";
import type { StoredMessage } from "../ports/message-repository.ts";

/** What an email says. The email itself and the preview in the demo are both made from it. */
export type EmailContent = EmailPreview;

const codeLine = "Type this code into the app. It works once, for 10 minutes.";
const ignoreNote =
  "If this was not you, you can ignore this email. Nobody can use the code without your mailbox. Never give it to anybody.";
const sharedLogin = "It is the same login as in the other apps by Abdullah Al Jubayer.";

export interface ReportedMessage {
  group: { id: string; name: string };
  message: Pick<StoredMessage, "id" | "text" | "createdAt" | "author" | "photo">;
  by: { id: string; name: string };
}

export const emails = {
  /** Without the name, because anybody can type any name next to any address. */
  signUp: (code: string): EmailContent => ({
    when: "You sign up",
    subject: `${code} is your Life Pulse code`,
    title: "Welcome to Life Pulse",
    lines: ["One more step, and your account is ready.", codeLine],
    code,
    note: ignoreNote,
  }),

  /** For a sign-up with an address that has a login already, here or in another app with the same login list. */
  signUpWithLogin: (code: string): EmailContent => ({
    when: "You sign up, but you have a login already",
    subject: `${code} is your Life Pulse code`,
    title: "You have a login already",
    lines: [
      `Somebody, probably you, wanted to make a Life Pulse account with this email address. It has a login already. ${sharedLogin}`,
      `This code logs you in, and your password stays the same. ${codeLine}`,
    ],
    code,
    note: ignoreNote,
  }),

  reset: (code: string): EmailContent => ({
    when: "You have forgotten your password",
    subject: `${code} is your code for a new password`,
    title: "Choose a new password",
    lines: [codeLine, `The new password then counts everywhere. ${sharedLogin}`],
    code,
    note: ignoreNote,
  }),

  passwordChanged: (): EmailContent => ({
    when: "Your password was changed",
    subject: "Your password was changed",
    title: "Your password was changed",
    lines: [`You were logged out of Life Pulse on all other devices. ${sharedLogin}`],
    code: null,
    note: 'If this was not you, open Life Pulse now, tap "Log in" and then "Forgot your password?" to choose a new one.',
  }),

  accountDeleted: (): EmailContent => ({
    when: "You delete your account",
    subject: "Your Life Pulse account was deleted",
    title: "Your account was deleted",
    lines: [`Everything that you had in Life Pulse is gone. Only your login stays. ${sharedLogin}`],
    code: null,
    note: "If this was not you, please change the password of your login.",
  }),

  /** For the person who runs Life Pulse. The ids are for the command in docs/HANDOVER.md. */
  messageReported: ({ group, message, by }: ReportedMessage): EmailContent => ({
    when: "You report a message",
    subject: "A message in Life Pulse was reported",
    title: "A message was reported",
    lines: [
      `Group: ${group.name} (${group.id})`,
      `Message: ${message.id}, from ${message.createdAt.toISOString().slice(0, 16).replace("T", " ")} UTC`,
      `Written by: ${message.author?.name ?? "nobody"} (${message.author?.id ?? "-"})`,
      `Reported by: ${by.name} (${by.id})`,
      ...(message.photo ? ["It has a photo, which is not in this email. The command can show it."] : []),
      `Text: ${message.text || "none"}`,
    ],
    code: null,
    note: 'How to delete this message or lock an account: docs/HANDOVER.md, "A reported message".',
  }),
};
