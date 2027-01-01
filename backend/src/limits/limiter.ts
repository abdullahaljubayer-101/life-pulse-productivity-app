import { Inject, Injectable } from "@nestjs/common";
import { AppError } from "../common/errors/app-error.ts";
import { Secrets } from "../common/secrets.ts";
import type { Database, Repositories } from "../ports/database.ts";
import type { RateLimitRepository, RateLimitWindow } from "../ports/rate-limit-repository.ts";
import { DATABASE } from "../ports/tokens.ts";
import type { Limit } from "./limits.ts";

/**
 * Counts in the database and not in memory, because Vercel runs several copies of the API that do not know each other.
 * Emails and addresses are personal, so the database only gets a code that nobody can turn back.
 */
@Injectable()
export class Limiter {
  constructor(
    @Inject(DATABASE) private readonly database: Database,
    private readonly secrets: Secrets,
  ) {}

  /** Counts one use by `who` and throws when there were too many. */
  async take(limit: Limit, ...who: string[]): Promise<void> {
    const { rateLimits } = this.database.repositories;
    try {
      const hits = await this.count(rateLimits, limit, who);
      // A new window is a good moment to forget the old ones, so the table stays small without an extra job.
      if (hits === 1) await rateLimits.deleteExpired(new Date());
    } catch (cause) {
      if (cause instanceof AppError) throw cause;
      throw new AppError("unavailable", "The database is not ready. Please try again in a minute.", { cause });
    }
  }

  /** The same inside a transaction. When something else stops the transaction, this use does not count. */
  async takeIn({ rateLimits }: Pick<Repositories, "rateLimits">, limit: Limit, ...who: string[]): Promise<void> {
    await this.count(rateLimits, limit, who);
  }

  /** For something that can be left out. Counts `hits` uses if they all fit, and says whether they did. */
  async hasRoom(limit: Limit, hits: number, ...who: string[]): Promise<boolean> {
    return this.database.repositories.rateLimits.hitIfRoom(this.windowOf(limit, who), hits, limit.max);
  }

  private async count(rateLimits: RateLimitRepository, limit: Limit, who: string[]): Promise<number> {
    const window = this.windowOf(limit, who);
    const hits = await rateLimits.hit(window);
    if (hits > limit.max) throw tooMany(Math.ceil((window.expiresAt.getTime() - Date.now()) / 1000), limit.reason);
    return hits;
  }
  private windowOf({ name, seconds }: Limit, who: string[]): RateLimitWindow {
    const now = Date.now();
    const length = seconds * 1000;
    const windowStart = now - (now % length);
    return { bucket: `${name}:${this.secrets.hash("limit", name, ...who)}`, windowStart: new Date(windowStart), expiresAt: new Date(windowStart + length) };
  }
}

function tooMany(retryAfterSeconds: number, reason = "That was a bit fast."): AppError {
  const message = `${reason} Please try again in ${inWords(retryAfterSeconds)}.`;
  return new AppError("too_many_requests", message, { retryAfterSeconds });
}

function inWords(seconds: number): string {
  const [count, unit] = seconds > 5400 ? [Math.ceil(seconds / 3600), "hour"] : [Math.ceil(seconds / 60), "minute"];
  return `${count} ${unit}${count === 1 ? "" : "s"}`;
}
