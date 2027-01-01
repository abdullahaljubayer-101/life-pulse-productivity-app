import {
  PhoneChats,
  PhoneFile,
  PhonePlans,
  SyncLoop,
  newId,
  noConnection,
  ApiError,
  errorSchema,
  readAnswer,
  syncAnswerSchema,
  type AskApi,
  type ChangeKind,
  type InputOf,
  type NewChange,
  type Profile,
  type SyncQuestion,
} from "@life-pulse/shared";
import type { Response } from "supertest";
import type { Device } from "./devices.ts";
import { phoneSql } from "./phone-sql.ts";

/** The part of the real app that works without internet, on a real file, with the real API. */
export class RealPhone {
  /** What happens with the next requests. The internet can stop before the API gets one, or before its answer is here. */
  internet: "on" | "off" | "stops before the answer" = "on";
  asked: SyncQuestion[] = [];
  /** Happens once, while the next question is on its way. */
  meanwhile: (() => void) | undefined;
  isLoginOver = false;
  sql!: ReturnType<typeof phoneSql>;
  file!: PhoneFile;
  plans!: PhonePlans;
  chats!: PhoneChats;
  loop!: SyncLoop;
  /** What was asked for the chats. */
  askedForChats: string[] = [];

  constructor(
    readonly device: Device,
    readonly path: string,
    readonly profile: Profile,
  ) {
    this.start();
    this.file.saveProfile(profile);
  }

  /** Like opening the app. All that it knows comes from the file. */
  start(): void {
    this.sql = phoneSql(this.path);
    this.file = new PhoneFile(this.sql);
    this.plans = new PhonePlans(this.file);
    this.chats = new PhoneChats({
      file: this.file,
      myId: this.profile.id,
      ask: this.askForChats,
      // Live messages have their own tests.
      openLive: () => ({ renew: () => undefined, close: () => undefined }),
      groupIds: () => [...(this.plans.getState().data?.groups.keys() ?? [])],
      onGroupChanged: () => undefined,
    });
    this.loop = new SyncLoop({
      plans: this.plans,
      ask: (question) => this.ask(question),
      alsoAsk: () => this.chats.sync(),
      onLoginOver: () => void (this.isLoginOver = true),
    });
  }
  /** The app is closed at this moment, without any chance to do something before. */
  restart(): void {
    this.close();
    this.start();
  }
  close(): void {
    this.loop.stop();
    this.chats.stop();
    this.file.close();
  }

  private readonly askForChats: AskApi = async (method, path, schema, body) => {
    if (this.internet === "off") throw noConnection();
    this.askedForChats.push(`${method} ${path}`);
    const answer: Response = await this.device.send(method.toLowerCase() as "get", path, body);
    if (this.internet !== "on") throw noConnection();
    return readAnswer({ ok: answer.ok, json: () => Promise.resolve(answer.status === 204 ? undefined : (answer.body as unknown)) }, schema);
  };
  private async ask(question: SyncQuestion) {
    if (this.internet === "off") throw noConnection();
    this.asked.push(question);
    const answer: Response = await this.device.send("post", "/sync", question);
    this.meanwhile?.();
    this.meanwhile = undefined;
    if (this.internet !== "on") throw noConnection();
    if (answer.status === 200) return syncAnswerSchema.parse(answer.body);
    const { code, message } = errorSchema.parse(answer.body).error;
    throw new ApiError(code, message);
  }

  do<Kind extends ChangeKind>(kind: Kind, input: InputOf<Kind>, rowId = newId()): string {
    this.plans.change({ kind, rowId, input } as NewChange, this.profile.timeZone);
    return rowId;
  }
  get shown() {
    return this.plans.getState().data!;
  }
  get waiting() {
    return this.plans.getState().waitingCount;
  }
  get notSaved() {
    return this.plans.getState().notSaved;
  }
}
