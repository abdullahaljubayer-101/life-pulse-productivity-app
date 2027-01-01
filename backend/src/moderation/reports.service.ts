import { Inject, Injectable } from "@nestjs/common";
import type { Reported } from "@life-pulse/shared";
import { AppError } from "../common/errors/app-error.ts";
import { notHere } from "../common/request/id.pipe.ts";
import { SETTINGS } from "../config/config.module.ts";
import type { Settings } from "../config/settings.ts";
import { emails } from "../emails/email-contents.ts";
import { Mailer } from "../emails/mailer.ts";
import { Limiter } from "../limits/limiter.ts";
import { limits } from "../limits/limits.ts";
import type { Database } from "../ports/database.ts";
import type { OwnGroup } from "../ports/group-repository.ts";
import { DATABASE } from "../ports/tokens.ts";
import type { User } from "../ports/user-repository.ts";

/** One email for each reported message, to the person who runs Life Pulse. */
@Injectable()
export class ReportsService {
  constructor(
    @Inject(DATABASE) private readonly database: Database,
    @Inject(SETTINGS) private readonly settings: Settings,
    private readonly limiter: Limiter,
    private readonly mailer: Mailer,
  ) {}

  async report(user: User, group: OwnGroup, messageId: string): Promise<Reported> {
    await this.limiter.take(limits.changes, user.id);
    const { blocks, messages } = this.database.repositories;
    const message = await messages.find(group.id, messageId);
    if (!message?.author || message.kind === "notice" || message.deletedAt) throw notHere("message");
    if (message.author.id === user.id) throw new AppError("not_allowed", "This is your own message. You can delete it.");

    const email = emails.messageReported({ group, message, by: user });
    // Nobody has to look at what sample people say, or at what visitors of the demo write to each other.
    if (user.kind !== "real" || message.author.kind !== "real") return { isSent: false, email };
    if (!(await blocks.addReport(user.id, message.id, new Date()))) return { isSent: true, email: null };
    try {
      await this.limiter.take(limits.reports, user.id);
      await this.limiter.take(limits.reportsOfEverybody);
      // The address that sends the codes. On a computer without one, the email goes into a folder.
      await this.mailer.send(this.settings.gmail?.user ?? "owner@life-pulse.test", email);
    } catch (error) {
      await blocks.takeBackReport(user.id, message.id);
      throw error;
    }
    return { isSent: true, email: null };
  }
}
