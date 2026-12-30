import { createHmac } from "node:crypto";
import { Inject, Injectable, type CanActivate, type ExecutionContext } from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import type { Request } from "express";
import { SETTINGS } from "../../config/config.module.ts";
import type { Settings } from "../../config/settings.ts";
import type { Database } from "../../ports/database.ts";
import { DATABASE } from "../../ports/tokens.ts";
import { AppError } from "../errors/app-error.ts";
import { clientNetwork } from "../request/client-network.ts";

interface RateLimitRule {
  /** Routes with the same name are counted together. */
  name: string;
  limit: number;
  seconds: number;
}

/** Limits how often one network may use a route: `@RateLimit({ name: "health", limit: 60, seconds: 60 })` */
export const RateLimit = Reflector.createDecorator<RateLimitRule>();

/**
 * Counts in the database and not in memory, because Vercel runs several copies of the API that do not know each other.
 * The address of a visitor is personal, so the database only gets a code that nobody can turn back.
 */
@Injectable()
export class RateLimitGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    @Inject(DATABASE) private readonly database: Database,
    @Inject(SETTINGS) private readonly settings: Settings,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const rule = this.reflector.getAllAndOverride(RateLimit, [context.getHandler(), context.getClass()]);
    if (!rule) return true;

    const network = clientNetwork(context.switchToHttp().getRequest<Request>(), this.settings.isOnVercel);
    const code = createHmac("sha256", this.settings.secretKey).update(network).digest("hex");
    const now = Date.now();
    const length = rule.seconds * 1000;
    const windowStart = now - (now % length);
    const windowEnd = windowStart + length;

    const hits = await this.count(`${rule.name}:${code}`, new Date(windowStart), new Date(windowEnd));
    if (hits > rule.limit) {
      const retryAfterSeconds = Math.ceil((windowEnd - now) / 1000);
      throw new AppError("too_many_requests", "That was a bit fast. Please try again in a moment.", { retryAfterSeconds });
    }
    return true;
  }

  private async count(bucket: string, windowStart: Date, expiresAt: Date): Promise<number> {
    const { rateLimits } = this.database.repositories;
    try {
      const hits = await rateLimits.hit({ bucket, windowStart, expiresAt });
      // A new window is a good moment to forget the old ones, so the table stays small without an extra job.
      if (hits === 1) await rateLimits.deleteExpired(new Date());
      return hits;
    } catch (cause) {
      throw new AppError("unavailable", "The database is not ready. Please try again in a minute.", { cause });
    }
  }
}
