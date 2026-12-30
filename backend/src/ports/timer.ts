export interface TimedTask {
  /** What to do, for example `end-call`. */
  name: string;
  /** Which row it is about. The task looks at the row again when its time has come. */
  id: string;
}

/** For something that happens later, because a serverless API cannot wait. */
export interface Timer {
  /** Brings the task back at this time, or a bit later. It can come twice, so doing it twice must be harmless. */
  runAt(time: Date, task: TimedTask): Promise<void>;
}
