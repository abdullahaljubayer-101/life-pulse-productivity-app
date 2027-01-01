import {
  changeSchema,
  copyOfPlanData,
  emptyPlanData,
  newId,
  playAll,
  playChange,
  putRow,
  removeRow,
  rowKinds,
  syncAnswerSchema,
  type Change,
  type ChangeKind,
  type ChangeOf,
  type PlanData,
  type SyncAnswer,
} from "@life-pulse/shared";
import type { Response } from "supertest";
import type { Device } from "./devices.ts";

/** A phone that works without internet, in short: what it knows, what waits, and how it asks. */
export class OfflinePhone {
  saved: PlanData = emptyPlanData();
  cursor: string | null = null;
  waiting: Change[] = [];
  timeZone = "Asia/Dhaka";
  /** How wrong its clock is, in milliseconds. */
  clockError = 0;

  constructor(readonly device: Device) {}

  /** What the person sees: what the API has said, with everything that waits on top. */
  get shown(): PlanData {
    const data = copyOfPlanData(this.saved);
    playAll(data, this.waiting);
    return data;
  }

  change<Kind extends ChangeKind>(kind: Kind, rowId: string, input: Partial<ChangeOf<Kind>["input"]> & object): Change {
    const at = new Date(Date.now() + this.clockError).toISOString();
    return changeSchema.parse({ id: newId(), at, timeZone: this.timeZone, kind, rowId, input });
  }
  /** Changes something without internet, and gives the id of what it is about. Throws when a rule says no. */
  do<Kind extends ChangeKind>(kind: Kind, input: Partial<ChangeOf<Kind>["input"]> & object, rowId = newId()): string {
    const change = this.change(kind, rowId, input);
    playChange(this.shown, change);
    this.waiting.push(change);
    return rowId;
  }

  ask(changes: object[] = [], cursor = this.cursor): Promise<Response> {
    return this.device.send("post", "/sync", { sentAt: new Date(Date.now() + this.clockError).toISOString(), cursor, changes });
  }

  /** Sends everything and takes in everything. Gives the results. */
  async sync(): Promise<SyncAnswer["results"]> {
    const results: SyncAnswer["results"] = [];
    let isWhole = false;
    for (;;) {
      const answer = syncAnswerSchema.parse((await this.ask(this.waiting.splice(0, 100))).body);
      results.push(...answer.results);
      if (answer.isWhole && !isWhole) this.saved = emptyPlanData();
      isWhole = answer.isWhole;
      for (const kind of rowKinds) for (const row of answer.rows[kind]) putRow(this.saved, kind, row);
      for (const { kind, key } of answer.deleted) removeRow(this.saved, kind, key);
      this.cursor = answer.cursor;
      if (!answer.hasMore && this.waiting.length === 0) return results;
    }
  }
}
