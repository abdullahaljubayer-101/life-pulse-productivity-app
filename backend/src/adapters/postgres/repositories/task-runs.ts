import type { Kysely } from "kysely";
import type { TaskRunRepository } from "../../../ports/task-run-repository.ts";
import type { Tables } from "../schema.ts";

export function createTaskRunRepository(db: Kysely<Tables>): TaskRunRepository {
  return {
    async start(task, runKey, now) {
      const row = await db
        .insertInto("task_runs")
        .values({ task, run_key: runKey, started_at: now, finished_at: null })
        .onConflict((conflict) =>
          conflict.columns(["task", "run_key"]).doUpdateSet({ started_at: now }).where("task_runs.finished_at", "is", null),
        )
        .returning("task")
        .executeTakeFirst();
      return row !== undefined;
    },

    async finish(task, runKey, now) {
      await db.updateTable("task_runs").set({ finished_at: now }).where("task", "=", task).where("run_key", "=", runKey).execute();
    },
  };
}
