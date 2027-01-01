import { Module } from "@nestjs/common";
import { EmailsModule } from "../emails/emails.module.ts";
import { BlocksService } from "./blocks.service.ts";
import { ModerationController } from "./moderation.controller.ts";
import { ReportsService } from "./reports.service.ts";

/** What somebody can do about people and messages that they do not want to see. */
@Module({ imports: [EmailsModule], controllers: [ModerationController], providers: [BlocksService, ReportsService] })
export class ModerationModule {}
