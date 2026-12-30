import { Inject, Injectable } from "@nestjs/common";
import { AppError } from "../common/errors/app-error.ts";
import { Secrets } from "../common/secrets.ts";
import type { Database } from "../ports/database.ts";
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
  async take({ name, max, seconds, reason }: Limit, ...who: string[]): Promise<void> {
    const now = Date.now();
    const length = seconds * 1000;
    const windowStart = now - (now % length);
    const windowEnd = windowStart + length;

    const bucket = `${name}:${this.secrets.hash("limit", name, ...who)}`;
    const hits = await this.count(bucket, new Date(windowStart), new Date(windowEnd));
    if (hits > max) throw tooMany(Math.ceil((windowEnd - now) / 1000), reason);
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

function tooMany(retryAfterSeconds: number, reason = "That was a bit fast."): AppError {
  const message = `${reason} Please try again in ${inWords(retryAfterSeconds)}.`;
  return new AppError("too_many_requests", message, { retryAfterSeconds });
}

function inWords(seconds: number): string {
  const [count, unit] = seconds > 5400 ? [Math.ceil(seconds / 3600), "hour"] : [Math.ceil(seconds / 60), "minute"];
  return `${count} ${unit}${count === 1 ? "" : "s"}`;
}
