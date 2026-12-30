import type { Kysely } from "kysely";
import type { Database, Repositories } from "../../ports/database.ts";
import { createEmailCodeRepository } from "./repositories/email-codes.ts";
import { createFileRepository } from "./repositories/files.ts";
import { createRateLimitRepository } from "./repositories/rate-limits.ts";
import { createSessionRepository } from "./repositories/sessions.ts";
import { createTaskRunRepository } from "./repositories/task-runs.ts";
import { createUserRepository } from "./repositories/users.ts";
import { createVisitRepository } from "./repositories/visits.ts";
import type { Tables } from "./schema.ts";

export function createPostgresDatabase(db: Kysely<Tables>): Database {
  return {
    kind: "postgres",
    repositories: createRepositories(db),
    transaction: (work) => db.transaction().execute((transaction) => work(createRepositories(transaction))),
    async check() {
      // From the newest migration, so a forgotten one is noticed at once.
      await db.selectFrom("task_runs").select("task").limit(1).execute();
    },
    close: () => db.destroy(),
  };
}

function createRepositories(db: Kysely<Tables>): Repositories {
  return {
    users: createUserRepository(db),
    sessions: createSessionRepository(db),
    emailCodes: createEmailCodeRepository(db),
    visits: createVisitRepository(db),
    files: createFileRepository(db),
    rateLimits: createRateLimitRepository(db),
    taskRuns: createTaskRunRepository(db),
  };
}
