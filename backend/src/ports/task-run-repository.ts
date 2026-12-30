/** Remembers which task has run, because a schedule can start it twice or not at all. */
export interface TaskRunRepository {
  /** Returns `false` when this run was finished before. One that stopped in the middle may start again. */
  start(task: string, runKey: string, now: Date): Promise<boolean>;
  finish(task: string, runKey: string, now: Date): Promise<void>;
}
