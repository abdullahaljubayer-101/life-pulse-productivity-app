import type { Database, Repositories } from "../../ports/database.ts";
import { createMemoryRateLimitRepository } from "./repositories/rate-limits.ts";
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

  return {
    kind: "memory",
    repositories: createRepositories((step) => inOrder(() => step(store))),
    transaction: (work) =>
      inOrder(async () => {
        const copy = structuredClone(store);
        const result = await work(createRepositories((step) => Promise.resolve(copy).then(step)));
        store = copy;
        return result;
      }),
    check: () => Promise.resolve(),
    close: () => Promise.resolve(),
  };
}

function createRepositories(run: RunStep): Repositories {
  return { rateLimits: createMemoryRateLimitRepository(run) };
}
