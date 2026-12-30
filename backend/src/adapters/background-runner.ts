import { Logger } from "@nestjs/common";
import { describeError } from "../common/errors/describe-error.ts";
import type { BackgroundTasks } from "../ports/background-tasks.ts";

export class BackgroundRunner implements BackgroundTasks {
  private readonly logger = new Logger("BackgroundTasks");
  private readonly open = new Set<Promise<void>>();

  /** `keepAlive` tells the hosting company to wait for the work. */
  constructor(private readonly keepAlive: (work: Promise<void>) => void = () => undefined) {}

  run(name: string, work: () => Promise<unknown>): void {
    const done = this.guard(name, work).finally(() => this.open.delete(done));
    this.open.add(done);
    this.keepAlive(done);
  }

  async finish(): Promise<void> {
    while (this.open.size > 0) await Promise.all(this.open);
  }

  private async guard(name: string, work: () => Promise<unknown>): Promise<void> {
    try {
      await work();
    } catch (error) {
      this.logger.error({ message: "Background task failed", task: name, error: describeError(error) });
    }
  }
}
