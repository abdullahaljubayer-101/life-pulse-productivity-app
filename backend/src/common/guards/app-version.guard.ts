import { Inject, Injectable, type CanActivate, type ExecutionContext } from "@nestjs/common";
import { appVersionHeader, isOlderVersion } from "@life-pulse/shared";
import type { Request } from "express";
import { SETTINGS } from "../../config/config.module.ts";
import type { Settings } from "../../config/settings.ts";
import { AppError } from "../errors/app-error.ts";

/** Asks people with a phone app that is too old to update it. The web app is always new, so it sends no version. */
@Injectable()
export class AppVersionGuard implements CanActivate {
  constructor(@Inject(SETTINGS) private readonly settings: Settings) {}

  canActivate(context: ExecutionContext): boolean {
    const version = context.switchToHttp().getRequest<Request>().header(appVersionHeader);
    if (version !== undefined && isOlderVersion(version, this.settings.oldestAppVersion)) {
      throw new AppError("update_required", "This version of the app is too old. Please install the new one.");
    }
    return true;
  }
}
