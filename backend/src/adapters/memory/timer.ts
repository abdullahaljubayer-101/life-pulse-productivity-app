import type { TimedTask, Timer } from "../../ports/timer.ts";

/** Has no clock of its own. A test asks which tasks are due at a time, so it never has to wait. */
export class MemoryTimer implements Timer {
  private waiting: { time: Date; task: TimedTask }[] = [];

  runAt(time: Date, task: TimedTask): Promise<void> {
    this.waiting.push({ time, task: { ...task } });
    return Promise.resolve();
  }

  /** Takes out all tasks whose time has come, the earliest first. */
  takeDue(now: Date): TimedTask[] {
    const due = this.waiting.filter(({ time }) => time <= now).sort((a, b) => a.time.getTime() - b.time.getTime());
    this.waiting = this.waiting.filter(({ time }) => time > now);
    return due.map(({ task }) => task);
  }
}
