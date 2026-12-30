/** For work that nobody has to wait for, like sending an email. */
export interface BackgroundTasks {
  /**
   * Starts the work and returns at once. A failure goes to the log under this name, and the person does not see it.
   * So the answer, and the time it takes, are the same whatever the work finds out.
   */
  run(name: string, work: () => Promise<unknown>): void;

  /** Waits until everything that was started is done. */
  finish(): Promise<void>;
}
