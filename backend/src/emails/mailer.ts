import { Inject, Injectable } from "@nestjs/common";
import { Limiter } from "../limits/limiter.ts";
import { limits } from "../limits/limits.ts";
import type { EmailSender } from "../ports/email-sender.ts";
import { EMAIL_SENDER } from "../ports/tokens.ts";
import type { EmailContent } from "./email-contents.ts";
import { renderEmail } from "./render-email.ts";

@Injectable()
export class Mailer {
  constructor(
    @Inject(EMAIL_SENDER) private readonly sender: EmailSender,
    private readonly limiter: Limiter,
  ) {}

  /** Emails go out in the background, so call this first. Otherwise somebody waits for a code that cannot come. */
  check(): Promise<void> {
    return this.sender.check();
  }

  async send(to: string, content: EmailContent): Promise<void> {
    await this.limiter.take(limits.emailsOfEverybody);
    await this.sender.send({ to, ...renderEmail(content) });
  }
}
