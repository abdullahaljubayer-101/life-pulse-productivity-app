import type { Database, Repositories } from "../../ports/database.ts";
import { createMemoryBlockRepository } from "./repositories/blocks.ts";
import { createMemoryCategoryRepository } from "./repositories/categories.ts";
import { createMemoryEmailCodeRepository } from "./repositories/email-codes.ts";
import { createMemoryFileRepository } from "./repositories/files.ts";
import { createMemoryGroupRepository } from "./repositories/groups.ts";
import { createMemoryHabitRepository } from "./repositories/habits.ts";
import { createMemoryMessageRepository } from "./repositories/messages.ts";
import { createMemoryMoneyRepository } from "./repositories/money.ts";
import { createMemoryProjectRepository } from "./repositories/projects.ts";
import { createMemoryRateLimitRepository } from "./repositories/rate-limits.ts";
import { createMemorySessionRepository } from "./repositories/sessions.ts";
import { createMemorySyncRepository } from "./repositories/sync.ts";
import { createMemoryTaskRunRepository } from "./repositories/task-runs.ts";
import { createMemoryTodoRepository } from "./repositories/todos.ts";
import { createMemoryUserRepository } from "./repositories/users.ts";
import { createMemoryVisitRepository } from "./repositories/visits.ts";
import { emptyStore, type RunStep } from "./store.ts";

/** Keeps everything in this process and forgets it at the end. For tests and for a first look without a database. */
export function createMemoryDatabase(): Database {
  let store = emptyStore();
  let lastStep: Promise<unknown> = Promise.resolve();

  /** One step after the other, so a step never sees half of a transaction. */
  function inOrder<T>(step: () => T | Promise<T>): Promise<T> {
    const result = lastStep.then(step);
    lastStep = result.catch(() => undefined);
    return result;
  }

  const transaction: Database["transaction"] = (work) =>
    inOrder(async () => {
      const copy = structuredClone(store);
      const result = await work(createRepositories((step) => Promise.resolve(copy).then(step)));
      store = copy;
      return result;
    });

  return {
    kind: "memory",
    repositories: createRepositories((step) => inOrder(() => step(store))),
    transaction,
    // All steps come one after the other anyway.
    change: (_ownerId, work) => transaction(work),
    size: () => Promise.resolve(0),
    check: () => Promise.resolve(),
    close: () => Promise.resolve(),
  };
}

function createRepositories(run: RunStep): Repositories {
  return {
    users: createMemoryUserRepository(run),
    sessions: createMemorySessionRepository(run),
    emailCodes: createMemoryEmailCodeRepository(run),
    visits: createMemoryVisitRepository(run),
    groups: createMemoryGroupRepository(run),
    messages: createMemoryMessageRepository(run),
    blocks: createMemoryBlockRepository(run),
    files: createMemoryFileRepository(run),
    rateLimits: createMemoryRateLimitRepository(run),
    taskRuns: createMemoryTaskRunRepository(run),
    categories: createMemoryCategoryRepository(run),
    projects: createMemoryProjectRepository(run),
    todos: createMemoryTodoRepository(run),
    habits: createMemoryHabitRepository(run),
    money: createMemoryMoneyRepository(run),
    sync: createMemorySyncRepository(run),
  };
}
