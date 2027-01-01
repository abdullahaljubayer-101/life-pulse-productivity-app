import { Inject, Injectable, Logger } from "@nestjs/common";
import {
  ApiError,
  changeSchema,
  hasToWait,
  longestWaitInDays,
  missingWithout,
  tooOld,
  type Change,
  type ChangeResult,
  type SyncAnswer,
  type SyncQuestion,
} from "@life-pulse/shared";
import { Changes } from "../changes/changes.ts";
import { AppError } from "../common/errors/app-error.ts";
import { describeError } from "../common/errors/describe-error.ts";
import { Limiter } from "../limits/limiter.ts";
import { lateChangesOf, limits } from "../limits/limits.ts";
import type { Database } from "../ports/database.ts";
import { DATABASE } from "../ports/tokens.ts";
import type { User } from "../ports/user-repository.ts";
import type { CurrentSession } from "../sessions/sessions.service.ts";
import { aboutOf, applyChange } from "./apply-change.ts";
import { readCursor } from "./sync-cursor.ts";
import { whatIsNew, whatIsNewInGroups } from "./what-is-new.ts";

const longestWait = longestWaitInDays * 24 * 60 * 60 * 1000;

// These stop the transaction of a change, so that nothing is remembered of it.
const nothingToDo = new Error("Nothing to do");
const isTooOld = new Error("Too old");
/** Somebody can read this hours later, so it cannot say "in 3 hours". All limits for these changes are for one day. */
const tooManyText = "You have added or changed very much on this day. Please try again tomorrow.";
const tooOldText = `This has waited for more than ${longestWaitInDays} days, so it cannot be sent any more. Please look if it is there. If not, enter it again.`;

/**
 * For the phone without internet. It sends its changes in the order in which they were made, and gets everything that it
 * does not have yet. All rules are the same as in the other routes.
 */
@Injectable()
export class SyncService {
  private readonly logger = new Logger(SyncService.name);

  constructor(
    @Inject(DATABASE) private readonly database: Database,
    private readonly changes: Changes,
    private readonly limiter: Limiter,
  ) {}

  async run({ user }: CurrentSession, { sentAt, cursor: text, groups, changes }: SyncQuestion): Promise<SyncAnswer> {
    const now = new Date();
    const cursor = readCursor(text);
    const isInTheMiddle = [cursor, ...(groups ?? []).map((one) => readCursor(one.cursor))].some((one) => one?.rest);
    const isNextPart = isInTheMiddle && changes.length === 0;
    await this.limiter.take(isNextPart ? limits.syncParts : limits.syncs, user.id);

    // The clock of a phone can be wrong. At this moment, both clocks should say the same.
    const clockError = now.getTime() - new Date(sentAt).getTime();
    const results = await this.saveAll(user, changes, clockError);
    const answer = { now: now.toISOString(), results, ...(await whatIsNew(this.database.repositories, user.id, cursor)) };
    // First all of the person. An app from before groups does not ask for more.
    if (!groups || answer.hasMore) return answer;
    return { ...answer, ...(await whatIsNewInGroups(this.database.repositories, user.id, groups)) };
  }

  private async saveAll(user: User, changes: SyncQuestion["changes"], clockError: number): Promise<ChangeResult[]> {
    const results: ChangeResult[] = [];
    const missing = new Set<string>();
    for (const sent of changes) {
      const { success, data: change } = changeSchema.safeParse(sent);
      if (!success) {
        results.push({ id: sent.id, result: "refused", code: "invalid_input", message: "The server cannot read this. Please update the app." });
        continue;
      }
      // Its project or habit was refused a moment ago. It stays on the phone, next to that one.
      if (hasToWait(missing, change)) continue;
      const result = await this.save(user, change, clockError);
      results.push(result);
      if (result.result === "failed") break;
      if (result.result === "refused") for (const id of missingWithout(change)) missing.add(id);
    }
    return results;
  }

  /** Each change is a step of its own, so one that is refused does not stop the others. */
  private async save(user: User, change: Change, clockError: number): Promise<ChangeResult> {
    const { id, timeZone } = change;
    const now = new Date();
    const at = new Date(Math.min(new Date(change.at).getTime() + clockError, now.getTime()));
    try {
      await this.changes.at(user, { at, timeZone, isLate: true }, aboutOf(change), async (moment) => {
        // First of all, because an old phone can send something again that has counted long ago.
        if (!(await moment.own.sync.remember(user.id, id, now))) return;
        if (now.getTime() - at.getTime() > longestWait) throw isTooOld;
        await this.limiter.takeIn(moment.own, lateChangesOf(user), user.id);
        if (!(await applyChange(moment, change))) throw nothingToDo;
      });
      return { id, result: "saved" };
    } catch (error) {
      if (error === nothingToDo) return { id, result: "saved" };
      if (error === isTooOld) return { id, result: "refused", code: tooOld, message: tooOldText };
      if (error instanceof AppError && error.code === "too_many_requests") return { id, result: "refused", code: error.code, message: tooManyText };
      const isRule = error instanceof ApiError || (error instanceof AppError && error.status < 500);
      if (isRule) return { id, result: "refused", code: error.code, message: error.message };
      this.logger.error({ message: "A change of a phone failed", kind: change.kind, error: describeError(error) });
      return { id, result: "failed" };
    }
  }
}
