import type { Kysely } from "kysely";
import type { Database, Repositories } from "../../ports/database.ts";
import { createRateLimitRepository } from "./repositories/rate-limits.ts";
import type { Tables } from "./schema.ts";

export function createPostgresDatabase(db: Kysely<Tables>): Database {
  return {
    kind: "postgres",
    repositories: createRepositories(db),
    transaction: (work) => db.transaction().execute((transaction) => work(createRepositories(transaction))),
    async check() {
      await db.selectFrom("rate_limits").select("hits").limit(1).execute();
    },
    close: () => db.destroy(),
  };
}

function createRepositories(db: Kysely<Tables>): Repositories {
  return { rateLimits: createRateLimitRepository(db) };
}
