import { Inject, Injectable } from "@nestjs/common";
import type { Health } from "@life-pulse/shared";
import { AppError } from "../common/errors/app-error.ts";
import type { Database } from "../ports/database.ts";
import { DATABASE } from "../ports/tokens.ts";

@Injectable()
export class HealthService {
  constructor(@Inject(DATABASE) private readonly database: Database) {}

  /** Asks the database a real question. That also keeps the free database awake, which sleeps after a quiet week. */
  async check(): Promise<Health> {
    try {
      await this.database.check();
    } catch (cause) {
      throw new AppError("unavailable", "The database is not ready. Please try again in a minute.", { cause });
    }
    return {
      status: "ok",
      database: this.database.kind,
      uptimeSeconds: Math.round(process.uptime() * 10) / 10,
    };
  }
}
