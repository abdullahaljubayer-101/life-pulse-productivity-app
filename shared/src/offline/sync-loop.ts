import { ApiError } from "../api-error.ts";
import { groupsAfter, type PhonePlans } from "./phone-plans.ts";
import type { ChangeResult, SyncAnswer, SyncQuestion } from "./sync.ts";

// This code runs on phones and in the tests, and both have these two.
declare const setTimeout: (work: () => void, milliseconds: number) => number;
declare const clearTimeout: (timer: number | undefined) => void;

const seconds = (count: number) => count * 1000;
/** While somebody uses the app. So changes from the website come without a tap. */
const everyMinute = seconds(60);
/** Quick taps go together. And 20 requests a minute are allowed, so there is a pause between two of them. */
const afterChange = 300;
const betweenTwo = seconds(4);
const longestPause = seconds(60);

interface LoopParts {
  plans: PhonePlans;
  /** Asks the API with the key of this person, whoever is logged in by then. */
  ask: (question: SyncQuestion) => Promise<SyncAnswer>;
  /** What else the app asks at the same times. The chats have questions of their own. */
  alsoAsk?: () => Promise<void>;
  /** The API does not know this login any more. */
  onLoginOver: () => void;
}
export interface LoopState {
  isBusy: boolean;
  /** Why the last talk did not work. */
  problem: ApiError | null;
}

/**
 * Sends what waits, and asks what is new: after each change, when the app opens, when the internet is back, and once a
 * minute while somebody uses it. It belongs to one person. After `stop`, no late answer does anything.
 */
export class SyncLoop {
  private state: LoopState = { isBusy: false, problem: null };
  private readonly listeners = new Set<() => void>();
  private timer: number | undefined;
  private running: Promise<void> | null = null;
  private lastStart = 0;
  private failuresInRow = 0;
  private isStopped = false;
  private isAwake = true;

  private readonly parts: LoopParts;

  constructor(parts: LoopParts) {
    this.parts = parts;
  }

  readonly getState = (): LoopState => this.state;
  readonly subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  /** Does all of it now, and ends when nothing waits any more. Throws when it did not work. */
  now(): Promise<void> {
    if (this.isStopped) return Promise.resolve();
    // Something can have changed after the running one has looked. So there is another one after it.
    const before = this.running ?? Promise.resolve();
    const next = before.catch(() => undefined).then(() => this.talk());
    this.running = next;
    const isLast = () => this.running === next;
    next.then(
      () => isLast() && this.end(null),
      (error: unknown) => isLast() && this.end(error),
    );
    return next;
  }
  /** The same in a moment. Nobody waits for it, and a problem is only shown. */
  soon(): void {
    this.plan(Math.max(afterChange, this.lastStart + betweenTwo - Date.now()));
  }
  /** Without `isAwake`, the app is in the background, where a phone stops it at any moment. So what waits is sent right now. */
  setAwake(isAwake: boolean): void {
    this.isAwake = isAwake;
    clearTimeout(this.timer);
    if (isAwake || this.parts.plans.getState().waitingCount > 0) this.quietly();
  }
  /** Also for the internet that is back. One that is running already takes everything along. */
  quietly(): void {
    if (!this.running) this.now().catch(() => undefined);
  }
  stop(): void {
    this.isStopped = true;
    clearTimeout(this.timer);
    this.listeners.clear();
  }

  private async talk(): Promise<void> {
    const { plans, ask } = this.parts;
    clearTimeout(this.timer);
    this.show({ ...this.state, isBusy: true });
    for (;;) {
      if (this.isStopped) return;
      this.lastStart = Date.now();
      const sent = plans.nextToSend();
      let results: ChangeResult[] = [];
      let answers: SyncAnswer[] = [];
      let changes = sent.map(({ change }) => change as object as SyncQuestion["changes"][number]);
      let cursor = plans.howFar;
      let groups = plans.knownGroups;
      // All parts first, and then they are written in one step. If the internet stops here, it starts again from before.
      for (let hasMore = true; hasMore; ) {
        const answer = await ask({ sentAt: new Date().toISOString(), cursor, groups, changes });
        if (this.isStopped) return;
        // The API can want to start from the beginning, also in the middle.
        const startsAgain = answer.isWhole && answers[0]?.isWhole === false;
        if (startsAgain) answers = [];
        answers.push(answer);
        results = [...results, ...answer.results];
        ({ cursor, hasMore } = answer);
        groups = startsAgain ? plans.knownGroups : groupsAfter(groups, answer);
        changes = [];
      }
      plans.saveTalk(sent, results, answers);
      if (results.some(({ result }) => result === "failed")) throw new ApiError("internal_error", "The server has a problem. Please try again in a minute.");
      if (plans.getState().waitingCount === 0) break;
    }
    await this.parts.alsoAsk?.();
  }

  private end(error: unknown): void {
    this.running = null;
    if (this.isStopped) return;
    const problem = error === null ? null : error instanceof ApiError ? error : new ApiError("internal_error", "This did not work. Please try again in a minute.");
    this.failuresInRow = problem ? this.failuresInRow + 1 : 0;
    this.show({ isBusy: false, problem });
    if (problem?.code === "not_signed_in") return this.parts.onLoginOver();
    // An app that is too old can only be helped by a new one. What waits stays on the phone for it.
    if (problem?.code === "update_required") return;
    this.plan(problem ? pauseAfter(problem, this.failuresInRow) : everyMinute);
  }

  private plan(pause: number): void {
    clearTimeout(this.timer);
    if (!this.isAwake || this.isStopped) return;
    this.timer = setTimeout(() => this.quietly(), pause);
  }
  private show(state: LoopState): void {
    this.state = state;
    for (const listener of this.listeners) listener();
  }
}

/** Longer each time, so a server with a problem is not asked all the time by all phones. */
function pauseAfter({ code }: ApiError, failuresInRow: number): number {
  return code === "too_many_requests" ? longestPause : Math.min(seconds(5) * 2 ** (failuresInRow - 1), longestPause);
}
