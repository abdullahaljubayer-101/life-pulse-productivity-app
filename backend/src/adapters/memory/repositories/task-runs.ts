import type { TaskRunRepository } from "../../../ports/task-run-repository.ts";
import type { RunStep } from "../store.ts";

export function createMemoryTaskRunRepository(run: RunStep): TaskRunRepository {
  return {
    start: (task, runKey) =>
      run(({ taskRuns }) => {
        const key = `${task} ${runKey}`;
        if (taskRuns.get(key)?.finishedAt) return false;
        taskRuns.set(key, { finishedAt: null });
        return true;
      }),

    finish: (task, runKey, now) =>
      run(({ taskRuns }) => {
        taskRuns.set(`${task} ${runKey}`, { finishedAt: now });
      }),
  };
}
