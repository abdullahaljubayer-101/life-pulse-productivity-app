import { Inject, Injectable, Logger } from "@nestjs/common";
import { longestWaitInDays } from "@life-pulse/shared";
import { describeError } from "../common/errors/describe-error.ts";
import { FilesService } from "../files/files.service.ts";
import { mostInChat } from "../limits/limits.ts";
import type { Database } from "../ports/database.ts";
import { DATABASE } from "../ports/tokens.ts";

const taskName = "nightly-cleanup";
/** The database removes everything of these visits in one step, so it is not too much at once. */
const visitsInOneStep = 25;

const days = (count: number) => count * 24 * 60 * 60 * 1000;
/**
 * The API refuses a change that has waited on a phone for more than 60 days. It remembers the changes that it has saved
 * for clearly longer, so none of them can come again after it was forgotten.
 */
export const daysToRememberChanges = longestWaitInDays + 10;
/** A phone that was away for longer gets everything again, so it needs no marks of what is gone. */
const daysToRememberDeletions = 60;

/**
 * Removes what has ended. Every step only takes what is over already, so it can run at any time and as often as it likes.
 * Nothing waits for it: whatever is over cannot be opened, also when this did not run.
 */
@Injectable()
export class CleanupService {
  private readonly logger = new Logger(CleanupService.name);

  constructor(
    @Inject(DATABASE) private readonly database: Database,
    private readonly files: FilesService,
  ) {}

  /** Once a day. Returns `false` when it was done today. A run that failed can be repeated. */
  async runForToday(): Promise<boolean> {
    const { taskRuns } = this.database.repositories;
    const today = new Date().toISOString().slice(0, 10);
    if (!(await taskRuns.start(taskName, today, new Date()))) return false;
    await this.removeEverythingOver();
    await taskRuns.finish(taskName, today, new Date());
    return true;
  }

  /** For each new visit, so ended ones do not pile up during a busy day. */
  async removeSomeVisits(): Promise<void> {
    const count = await this.database.repositories.visits.removeEnded(new Date(), 5);
    if (count > 0) await this.files.cleanUp();
  }

  private async removeEverythingOver(): Promise<void> {
    const { emailCodes, groups, rateLimits, sessions, sync } = this.database.repositories;
    const now = new Date();
    const removed = {
      visits: await this.try("visits", () => this.removeEndedVisits(now)),
      sessions: await this.try("sessions", () => sessions.removeExpired(now)),
      invites: await this.try("invites", () => groups.removeOverInvites(now)),
      messages: await this.try("messages", () => this.trimChats()),
      codes: await this.try("codes", () => emailCodes.removeExpired(now)),
      limits: await this.try("limits", () => rateLimits.deleteExpired(now)),
      changes: await this.try("changes", () => sync.forgetChanges(new Date(now.getTime() - days(daysToRememberChanges)))),
      deletions: await this.try("deletions", () => sync.forgetDeletions(new Date(now.getTime() - days(daysToRememberDeletions)))),
      // The last one, because the steps before put files on the list.
      files: await this.try("files", () => this.files.cleanUp()),
    };
    this.logger.log({ message: "Nightly cleanup", removed });
    if (Object.values(removed).includes(null)) throw new Error("A part of the nightly cleanup failed, see the log");
  }

  private async removeEndedVisits(now: Date): Promise<number> {
    let count = 0;
    for (;;) {
      const removed = await this.database.repositories.visits.removeEnded(now, visitsInOneStep);
      count += removed;
      if (removed < visitsInOneStep) return count;
    }
  }

  /** One group after the other, because nobody can write in a group while its old messages go. */
  private async trimChats(): Promise<number> {
    let count = 0;
    for (const groupId of await this.database.repositories.messages.listFull(mostInChat)) {
      count += await this.database.change(groupId, (own) => own.messages.trim(groupId, mostInChat));
    }
    return count;
  }

  /** One step that fails does not stop the others. */
  private async try(step: string, work: () => Promise<number>): Promise<number | null> {
    try {
      return await work();
    } catch (error) {
      this.logger.error({ message: "Cleanup step failed", step, error: describeError(error) });
      return null;
    }
  }
}
