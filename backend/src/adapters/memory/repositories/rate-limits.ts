import type { RateLimitRepository } from "../../../ports/rate-limit-repository.ts";
import type { RunStep } from "../store.ts";

export function createMemoryRateLimitRepository(run: RunStep): RateLimitRepository {
  return {
    hit: ({ bucket, windowStart, expiresAt }) =>
      run(({ rateLimits }) => {
        const key = `${bucket} ${windowStart.toISOString()}`;
        const window = rateLimits.get(key) ?? { hits: 0, expiresAt };
        window.hits += 1;
        rateLimits.set(key, window);
        return window.hits;
      }),

    hitIfRoom: ({ bucket, windowStart, expiresAt }, hits, max) =>
      run(({ rateLimits }) => {
        const key = `${bucket} ${windowStart.toISOString()}`;
        const before = rateLimits.get(key)?.hits ?? 0;
        if (before + hits > max) return false;
        rateLimits.set(key, { hits: before + hits, expiresAt });
        return true;
      }),

    deleteExpired: (now) =>
      run(({ rateLimits }) => {
        const expired = [...rateLimits].filter(([, window]) => window.expiresAt <= now);
        for (const [key] of expired) rateLimits.delete(key);
        return expired.length;
      }),
  };
}
