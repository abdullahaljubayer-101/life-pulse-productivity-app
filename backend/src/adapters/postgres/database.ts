import type { Kysely } from "kysely";
import type { Database, Repositories } from "../../ports/database.ts";
import { createCategoryRepository } from "./repositories/categories.ts";
import { createEmailCodeRepository } from "./repositories/email-codes.ts";
import { createFileRepository } from "./repositories/files.ts";
import { createGroupRepository } from "./repositories/groups.ts";
import { createHabitRepository } from "./repositories/habits.ts";
import { createMoneyRepository } from "./repositories/money.ts";
import { createProjectRepository } from "./repositories/projects.ts";
import { createRateLimitRepository } from "./repositories/rate-limits.ts";
import { createSessionRepository } from "./repositories/sessions.ts";
import { createSyncRepository } from "./repositories/sync.ts";
import { createTaskRunRepository } from "./repositories/task-runs.ts";
import { createTodoRepository } from "./repositories/todos.ts";
import { createUserRepository } from "./repositories/users.ts";
import { createVisitRepository } from "./repositories/visits.ts";
import type { Tables } from "./schema.ts";

export function createPostgresDatabase(db: Kysely<Tables>): Database {
  return {
    kind: "postgres",
    repositories: createRepositories(db),
    transaction: (work) => db.transaction().execute((transaction) => work(createRepositories(transaction))),
    change: (ownerId, work) =>
      db.transaction().execute(async (transaction) => {
        const own = createRepositories(transaction);
        // Whoever comes second waits here. Without it, two could wait for each other further down.
        await own.sync.takeTurn(ownerId);
        return work(own);
      }),
    async check() {
      // From the newest migration, so a forgotten one is noticed at once.
      await db.selectFrom("group_members").select("role").limit(1).execute();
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
    groups: createGroupRepository(db),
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
