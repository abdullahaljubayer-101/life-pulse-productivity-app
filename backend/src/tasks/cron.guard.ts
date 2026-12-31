import { Inject, Injectable, type CanActivate, type ExecutionContext } from "@nestjs/common";
import type { Request } from "express";
import { AppError } from "../common/errors/app-error.ts";
import { isSame } from "../common/secrets.ts";
import { SETTINGS } from "../config/config.module.ts";
import type { Settings } from "../config/settings.ts";

/** Vercel sends `CRON_SECRET` with its scheduled requests. Without the setting, the door stays closed. */
@Injectable()
export class CronGuard implements CanActivate {
  constructor(@Inject(SETTINGS) private readonly settings: Settings) {}

  canActivate(context: ExecutionContext): boolean {
    const { cronSecret } = this.settings;
    const sent = context.switchToHttp().getRequest<Request>().header("Authorization") ?? "";
    if (cronSecret && isSame(sent, `Bearer ${cronSecret}`)) return true;
    throw new AppError("not_allowed", "Only the schedule of the live site may start this.");
  }
}
