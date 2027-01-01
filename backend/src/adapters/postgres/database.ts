import { sql, type Kysely } from "kysely";
import type { Database, Repositories } from "../../ports/database.ts";
import { createBlockRepository } from "./repositories/blocks.ts";
import { createCategoryRepository } from "./repositories/categories.ts";
import { createEmailCodeRepository } from "./repositories/email-codes.ts";
import { createFileRepository } from "./repositories/files.ts";
import { createGroupRepository } from "./repositories/groups.ts";
import { createHabitRepository } from "./repositories/habits.ts";
import { createMessageRepository } from "./repositories/messages.ts";
import { createMoneyRepository } from "./repositories/money.ts";
import { createProjectRepository } from "./repositories/projects.ts";
import { createRateLimitRepository } from "./repositories/rate-limits.ts";
import { createSessionRepository } from "./repositories/sessions.ts";
import { createSyncRepository } from "./repositories/sync.ts";
import { createTaskRunRepository } from "./repositories/task-runs.ts";
import { createTodoRepository } from "./repositories/todos.ts";
import { createUserRepository } from "./repositories/users.ts";
import { createVisitRepository } from "./repositories/visits.ts";
import { schemaName, type Tables } from "./schema.ts";

export function createPostgresDatabase(db: Kysely<Tables>): Database {
  return {
    kind: "postgres",
    repositories: createRepositories(db),
    transaction: (work) => again(() => db.transaction().execute((transaction) => work(createRepositories(transaction)))),
    change: (ownerId, work) =>
      again(() =>
        db.transaction().execute(async (transaction) => {
          const own = createRepositories(transaction);
          // Whoever comes second waits here. Without it, two could wait for each other further down.
          await own.sync.takeTurn(ownerId);
          return work(own);
        }),
      ),
    async size() {
      const { rows } = await sql<{ size: string | null }>`
        select sum(pg_total_relation_size(pg_class.oid)) as size from pg_class
        join pg_namespace on pg_namespace.oid = pg_class.relnamespace
        where pg_namespace.nspname = ${schemaName} and pg_class.relkind = 'r'`.execute(db);
      return Number(rows[0]?.size ?? 0);
    },
    async check() {
      // From the newest migration, so a forgotten one is noticed at once.
      await db.selectFrom("messages").select("id").limit(1).execute();
    },
    close: () => db.destroy(),
  };
}

/**
 * Two requests can still wait for each other, for example when an account is deleted that has things in many groups.
 * Postgres then stops one of them, and nothing of it is saved. So it simply runs once more.
 */
async function again<T>(run: () => Promise<T>, tries = 3): Promise<T> {
  try {
    return await run();
  } catch (error) {
    if (tries <= 1 || (error as { code?: unknown }).code !== deadlock) throw error;
    return again(run, tries - 1);
  }
}
const deadlock = "40P01";

function createRepositories(db: Kysely<Tables>): Repositories {
  return {
    users: createUserRepository(db),
    sessions: createSessionRepository(db),
    emailCodes: createEmailCodeRepository(db),
    visits: createVisitRepository(db),
    groups: createGroupRepository(db),
    messages: createMessageRepository(db),
    blocks: createBlockRepository(db),
    files: createFileRepository(db),
    rateLimits: createRateLimitRepository(db),
    taskRuns: createTaskRunRepository(db),
    categories: createCategoryRepository(db),
    projects: createProjectRepository(db),
    todos: createTodoRepository(db),
    habits: createHabitRepository(db),
    money: createMoneyRepository(db),
    sync: createSyncRepository(db),
  };
}
