import { sql, type Kysely } from "kysely";
import type { RateLimitRepository } from "../../../ports/rate-limit-repository.ts";
import type { Tables } from "../schema.ts";

export function createRateLimitRepository(db: Kysely<Tables>): RateLimitRepository {
  return {
    async hit({ bucket, windowStart, expiresAt }) {
      // One statement, so two requests at the same moment can never read the same number.
      const { hits } = await db
        .insertInto("rate_limits")
        .values({ bucket, window_start: windowStart, hits: 1, expires_at: expiresAt })
        .onConflict((conflict) =>
          conflict.columns(["bucket", "window_start"]).doUpdateSet({ hits: sql`rate_limits.hits + 1` }),
        )
        .returning("hits")
        .executeTakeFirstOrThrow();
      return hits;
    },

    async deleteExpired(now) {
      const { numDeletedRows } = await db.deleteFrom("rate_limits").where("expires_at", "<=", now).executeTakeFirst();
      return Number(numDeletedRows);
    },
  };
}
