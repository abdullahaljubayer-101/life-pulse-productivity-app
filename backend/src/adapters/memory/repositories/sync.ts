import type { SyncRepository } from "../../../ports/sync-repository.ts";
import { byKey, isInPage, noticeChanges, type RunStep } from "../store.ts";

export function createMemorySyncRepository(run: RunStep): SyncRepository {
  return {
    state: (ownerId) =>
      run((store) => {
        noticeChanges(store, ownerId);
        return { ...store.counters.get(ownerId)! };
      }),
    listDeletions: (ownerId, changed) =>
      run(({ deletions }) =>
        [...deletions.values()]
          .filter((one) => one.ownerId === ownerId)
          .map((one) => ({ ...one, row: { kind: one.kind, key: one.key }, key: `${one.kind} ${one.key}` }))
          .filter((one) => isInPage(one.version, one.key, changed))
          .sort(byKey)
          .slice(0, changed.limit)
          .map(({ row }) => row),
      ),

    // All steps come one after the other anyway.
    takeTurn: () => Promise.resolve(),

    remember: (userId, changeId, now) =>
      run(({ changes }) => {
        const key = `${userId} ${changeId}`;
        if (changes.has(key)) return false;
        changes.set(key, now);
        return true;
      }),
    forgetChanges: (before) =>
      run(({ changes }) => {
        const old = [...changes].filter(([, appliedAt]) => appliedAt < before);
        for (const [key] of old) changes.delete(key);
        return old.length;
      }),
    forgetDeletions: (before) =>
      run(({ deletions, counters }) => {
        const old = [...deletions].filter(([, { deletedAt }]) => deletedAt < before);
        for (const [key, { ownerId, version }] of old) {
          deletions.delete(key);
          const counter = counters.get(ownerId)!;
          counter.prunedVersion = Math.max(counter.prunedVersion, version);
        }
        return old.length;
      }),
  };
}
