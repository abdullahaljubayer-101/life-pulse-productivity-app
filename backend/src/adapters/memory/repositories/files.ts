import type { FileRepository } from "../../../ports/file-repository.ts";
import type { RunStep } from "../store.ts";

export function createMemoryFileRepository(run: RunStep): FileRepository {
  return {
    announce: (storageKey, removeAfter) =>
      run(({ filesToRemove }) => {
        filesToRemove.set(storageKey, removeAfter);
      }),

    add: (file) =>
      run(({ files, filesToRemove }) => {
        files.set(file.id, { ...file });
        filesToRemove.delete(file.storageKey);
      }),

    find: (ownerId, id) =>
      run(({ files }) => {
        const file = files.get(id);
        return file?.ownerId === ownerId ? { ...file } : null;
      }),

    release: (ownerId, id, now) =>
      run(({ files, filesToRemove, users }) => {
        const file = files.get(id);
        if (file?.ownerId !== ownerId) return;
        files.delete(id);
        filesToRemove.set(file.storageKey, now);
        const owner = users.get(ownerId);
        if (owner?.photoFileId === id) owner.photoFileId = null;
      }),

    totalSize: () => run(({ files }) => [...files.values()].reduce((sum, { size }) => sum + size, 0)),

    listToRemove: (now, limit) =>
      run(({ filesToRemove }) =>
        [...filesToRemove]
          .filter(([, removeAfter]) => removeAfter <= now)
          .slice(0, limit)
          .map(([storageKey]) => storageKey),
      ),

    forgetRemoved: (storageKeys) =>
      run(({ filesToRemove }) => {
        for (const storageKey of storageKeys) filesToRemove.delete(storageKey);
      }),
  };
}
