import { createTransport, type Transporter } from "nodemailer";
import { assertOneReceiver, type Email, type EmailSender } from "../../ports/email-sender.ts";

export interface SmtpOptions {
  host: string;
  port: number;
  /** Encrypted from the first byte on, like Gmail on port 465. */
  secure: boolean;
  user: string;
  password: string;
}

export const gmail = { host: "smtp.gmail.com", port: 465, secure: true } as const;

/** Works with every mail server that speaks SMTP. */
export class SmtpEmailSender implements EmailSender {
  private readonly transport: Transporter;

  constructor(private readonly options: SmtpOptions) {
    const { host, port, secure, user, password } = options;
    this.transport = createTransport({
      host,
      port,
      secure,
      auth: { user, pass: password },
      connectionTimeout: 10_000,
      greetingTimeout: 10_000,
      socketTimeout: 15_000,
      // Our emails have no attachments. This stops a text from ever loading a file or an address.
      disableFileAccess: true,
      disableUrlAccess: true,
    });
  }

  check(): Promise<void> {
    return Promise.resolve();
  }

  async send(email: Email): Promise<void> {
    assertOneReceiver(email);
    try {
      await this.transport.sendMail({ from: { name: "Life Pulse", address: this.options.user }, ...email });
    } catch (error) {
      throw withoutAddress(error);
    }
  }
}

/** The message of a mail server often repeats the address, and errors end up in the log. So only its codes are kept. */
function withoutAddress(error: unknown): Error {
  const { code, responseCode } = error as { code?: string; responseCode?: number };
  return new Error(`The email was not sent (${code ?? "no code"}, answer ${responseCode ?? "none"})`);
}
