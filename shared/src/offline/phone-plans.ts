import { ApiError } from "../api-error.ts";
import { newId } from "../new-id.ts";
import { completeChange, hasToWait, missingWithout, tooOld, type NewChange } from "./changes.ts";
import type { NotSaved, PhoneFile, Waiting } from "./phone-file.ts";
import { copyOfPlanData, emptyPlanData, putRow, removeList, removeRow, type PlanData } from "./plan-data.ts";
import { playAll, playChange } from "./play.ts";
import { rowKinds, sharedKinds } from "./rows.ts";
import { mostChangesAtOnce, type ChangeResult, type GroupNews, type KnownGroups, type SyncAnswer } from "./sync.ts";

/** After this many problems of the API with one change, the person decides what happens with it. */
const mostFailures = 10;
/** The API takes 100 KB at once, and a letter of Bangla needs three bytes. */
const mostBytes = 90_000;
const minute = 60_000;

/** What the pages show. Each change makes a new one, so a page knows that it has to look again. */
export interface PhoneState {
  /** `null` until the API has given everything once. */
  data: PlanData | null;
  waitingCount: number;
  notSaved: NotSaved[];
}

/**
 * The plans of the person who is logged in, in the memory of the phone and in its file. The pages show what the API has
 * said, with everything on top that still waits for the internet. So a change that is refused goes away by itself.
 */
export class PhonePlans {
  private saved: PlanData;
  private shown: PlanData;
  private waiting: Waiting[];
  private notSaved: NotSaved[];
  private cursor: string | null;
  private groups: KnownGroups;
  private state: PhoneState;
  private readonly listeners = new Set<() => void>();

  private readonly file: PhoneFile;

  constructor(file: PhoneFile) {
    this.file = file;
    this.saved = file.saved();
    this.waiting = file.waiting();
    this.notSaved = file.notSaved();
    this.cursor = file.cursor;
    this.groups = file.knownGroups();
    this.shown = emptyPlanData();
    this.playAgain();
    this.state = this.look();
  }

  readonly getState = (): PhoneState => this.state;
  readonly subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };
  get howFar(): string | null {
    return this.cursor;
  }
  get knownGroups(): KnownGroups {
    return this.groups;
  }
  get unsentCount(): number {
    return this.waiting.length + this.notSaved.reduce((sum, { changes }) => sum + changes.length, 0);
  }

  /** Changes something at once, and puts it on the waiting list. Throws when a rule says no. */
  change(wanted: NewChange, timeZone: string): void {
    const change = completeChange(wanted, { id: newId(), at: this.nextMoment(), timeZone });
    playChange(this.shown, change);
    try {
      this.file.addWaiting([change]);
    } catch {
      // Nobody may see a change that is gone after a restart.
      this.playAgain();
      this.tell();
      throw new ApiError("internal_error", "This phone could not save it. Maybe its storage is full.");
    }
    this.waiting = this.file.waiting();
    this.tell();
  }
  /** The clock of a phone can jump back. The changes stay in their order all the same. */
  private nextMoment(): string {
    const now = new Date().toISOString();
    const last = this.waiting.at(-1)?.change.at ?? now;
    return last > now ? last : now;
  }

  /** What goes to the API next: the oldest ones, and not too much at once. */
  nextToSend(): Waiting[] {
    let bytes = 0;
    const next: Waiting[] = [];
    for (const one of this.waiting.slice(0, mostChangesAtOnce)) {
      bytes += bytesOf(JSON.stringify(one.change));
      if (next.length > 0 && bytes > mostBytes) break;
      next.push(one);
    }
    return next;
  }

  /** Takes in everything that the API has answered to these changes. */
  saveTalk(sent: Waiting[], results: ChangeResult[], answers: SyncAnswer[]): void {
    this.compareClocks(answers.at(-1)!);
    const resultOf = new Map(results.map((result) => [result.id, result]));
    const [done, failed, notSaved]: [number[], number[], NotSaved[]] = [[], [], []];
    const moved = new Set<Waiting>();
    for (const one of sent) {
      const result = resultOf.get(one.change.id);
      if (!result || moved.has(one)) continue;
      if (result.result === "saved") done.push(one.place);
      else if (result.result === "failed" && one.failures + 1 < mostFailures) failed.push(one.place);
      else {
        const group = this.withAllThatNeed(one, moved);
        done.push(...group.map(({ place }) => place));
        const { code = "internal_error", message = "The server could not save this." } = result;
        notSaved.push({ id: one.change.id, code, message, changes: group.map(({ change }) => change) });
      }
    }
    // Most of the time there is nothing new. Then no page has to look again.
    const isNews = answers.some(
      ({ isWhole, rows, deleted, groups }) =>
        isWhole || deleted.length > 0 || rowKinds.some((kind) => rows[kind].length > 0) || (groups && this.isNewInGroups(groups)),
    );
    if (sent.length === 0 && !isNews && answers.at(-1)?.cursor === this.cursor) return;
    this.file.saveTalk({ answers, done, failed, notSaved });
    this.takeRows(answers);
    this.waiting = this.file.waiting();
    this.notSaved = this.file.notSaved();
    this.playAgain();
    this.tell();
  }

  private isNewInGroups(groups: GroupNews[]): boolean {
    const known = new Map(this.groups.map((one) => [one.id, one]));
    return groups.length !== known.size || groups.some(({ id, version, cursor }) => known.get(id)?.version !== version || known.get(id)?.cursor !== cursor);
  }

  private compareClocks({ now }: SyncAnswer): void {
    const difference = new Date(now).getTime() - Date.now();
    // A request takes a moment, so a few seconds say nothing.
    const isNew = this.file.clockDifference === null || Math.abs(difference - this.file.clockDifference) > minute;
    if (isNew) this.file.saveClockDifference(difference);
  }

  /** A habit that was refused takes its ticks along, also the ones that somebody has made in the meantime. */
  private withAllThatNeed(refused: Waiting, moved: Set<Waiting>): Waiting[] {
    const missing = new Set(missingWithout(refused.change));
    const later = this.waiting.filter((one) => one.place > refused.place && !moved.has(one) && hasToWait(missing, one.change));
    for (const one of [refused, ...later]) moved.add(one);
    return [refused, ...later];
  }

  private takeRows(answers: SyncAnswer[]): void {
    if (answers[0]?.isWhole) removeList(this.saved, null);
    for (const answer of answers) takeAnswer(this.saved, answer);
    this.cursor = answers.at(-1)!.cursor;
    this.groups = this.file.knownGroups();
  }

  /**
   * Puts all of it at the end of the waiting list, in the same order. Each change keeps its number and its time. With
   * new ones, something that the API has saved long ago could count twice.
   */
  tryAgain(one: NotSaved): void {
    this.file.addWaiting(one.changes, one);
    this.waiting = this.file.waiting();
    this.notSaved = this.file.notSaved();
    this.playAgain();
    this.tell();
  }
  forget(one: NotSaved): void {
    this.file.removeNotSaved(one);
    this.notSaved = this.file.notSaved();
    this.tell();
  }

  private playAgain(): void {
    this.shown = copyOfPlanData(this.saved);
    playAll(this.shown, this.waiting.map(({ change }) => change));
  }
  private look(): PhoneState {
    return {
      // The same lists in a new object, because a page only looks if it is the same object.
      data: this.cursor === null ? null : { ...this.shown },
      waitingCount: this.waiting.length,
      notSaved: this.notSaved,
    };
  }
  private tell(): void {
    this.state = this.look();
    for (const listener of this.listeners) listener();
  }
}

/** Puts everything new in its place. The start of a whole answer is for the one who calls. */
export function takeAnswer(saved: PlanData, { rows, deleted, groups }: Pick<SyncAnswer, "rows" | "deleted" | "groups">): void {
  for (const kind of rowKinds) for (const row of rows[kind]) putRow(saved, kind, row);
  for (const { kind, key } of deleted) removeRow(saved, kind, key);
  if (!groups) return;
  const ids = new Set(groups.map(({ id }) => id));
  for (const id of saved.groups.keys()) {
    if (ids.has(id)) continue;
    removeList(saved, id);
    saved.groups.delete(id);
  }
  for (const news of groups) {
    if (news.isWhole) removeList(saved, news.id);
    for (const kind of sharedKinds) for (const row of news.rows[kind]) putRow(saved, kind, row);
    for (const { kind, key } of news.deleted) removeRow(saved, kind, key, news.id);
    if (news.row) saved.groups.set(news.id, news.row);
  }
}
/** How far the phone is after an answer, for the next question of the same talk. */
export const groupsAfter = (known: KnownGroups, { groups }: SyncAnswer): KnownGroups =>
  groups ? groups.map(({ id, cursor, version }) => ({ id, cursor, version })) : known;

/** An iPhone and Android have no `TextEncoder` that is fast, and this is exact enough: never less than it is. */
function bytesOf(text: string): number {
  let bytes = 0;
  for (let place = 0; place < text.length; place += 1) {
    const code = text.charCodeAt(place);
    bytes += code < 0x80 ? 1 : code < 0x800 ? 2 : 3;
  }
  return bytes;
}

/** What is too old stays too old. */
export const canTryAgain = ({ code }: NotSaved): boolean => code !== tooOld;
