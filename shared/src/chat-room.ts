import type { z } from "zod";
import { ApiError, nothingSchema } from "./api-error.ts";
import { reportedSchema, type Reported } from "./blocks.ts";
import {
  channelSchema, liveEvents, liveTimes, messageSchema, messagesSchema, sampleAnswerSchema, seenSchema, type Channel, type LiveEvent, type Message, type Messages, type NewMessage, type ReactionEmoji, type Seen,
} from "./chat.ts";
import type { Group } from "./group.ts";
import { newId } from "./new-id.ts";

// This code runs in browsers, on phones and in the tests, and all of them have these two.
declare const setTimeout: (work: () => void, milliseconds: number) => number;
declare const clearTimeout: (timer: number | undefined) => void;

type Live = NonNullable<Channel["live"]>;
/** One connection to one channel. After `onEnd`, it is over. */
export interface LiveConnection {
  /** A new pass for the same channel. */
  renew: (token: string) => void;
  close: () => void;
}
export interface LiveListener {
  onOpen: () => void;
  onEvent: (event: string, data: unknown) => void;
  onEnd: () => void;
}
/** Each app has its own way to connect. */
export type OpenLive = (live: Live, listener: LiveListener) => LiveConnection;
export type AskApi = <Answer>(method: "GET" | "POST" | "PUT" | "PATCH" | "DELETE", path: string, schema: z.ZodType<Answer>, body?: object) => Promise<Answer>;

/** A message that the API does not have yet. */
export interface WaitingMessage extends Required<Omit<NewMessage, "id">> {
  id: string;
  createdAt: string;
  /** What the page shows of the message that this one answers. */
  replyTo: Message["replyTo"];
  /** Why the API does not take it. Without it, it is simply sent a little later. */
  problem: string | null;
}
/** What an app can keep for the next time. */
export interface SavedChat {
  messages: Message[];
  change: number;
  hasOlder: boolean;
  reads: Seen["reads"];
  waiting: WaitingMessage[];
}
export interface ChatRoomState extends SavedChat {
  /** `false` until the first messages are there. */
  isLoaded: boolean;
  /** Why the last question did not work. */
  problem: ApiError | null;
  isLoadingOlder: boolean;
  /** Messages arrive at once. Otherwise the app asks for them from time to time. */
  isLive: boolean;
  /** The API has live messages right now. They have a limit for each day. */
  hasLive: boolean;
  online: string[];
  typing: string[];
  room: Seen["room"];
  /** What was before the first message was deleted to make room. */
  isTrimmed: boolean;
  /** The person is not in the group any more, or the group is gone. */
  isOver: boolean;
}

export interface ChatRoomParts {
  groupId: string;
  myId: string;
  ask: AskApi;
  openLive: OpenLive;
  saved?: SavedChat | null;
  /** After each change of what can be kept. */
  onSave?: (chat: SavedChat) => void;
  /** Somebody has come or gone, or a project was shared. */
  onGroupChanged?: () => void;
  onOver?: () => void;
}

const seconds = (count: number) => count * 1000;
/** After a lost connection. The first try can also fail because the service has just started a new day. */
const pauses = [1, 2, 4, 8, 15, 30, 60].map(seconds);
const nothingYet: SavedChat = { messages: [], change: 0, hasOlder: false, reads: [], waiting: [] };

/**
 * The chat of one group, as one person sees it. It puts together what the API answers and what comes live, so nothing is
 * missing and nothing is there twice. While it is open, it listens. If that does not work, it asks every 15 seconds.
 */
export class ChatRoom {
  private state: ChatRoomState;
  private readonly listeners = new Set<() => void>();
  private readonly parts: ChatRoomParts;
  private isOpen = false;
  private connection: LiveConnection | null = null;
  private channel: string | null = null;
  private failures = 0;
  /** Counts the tries to connect, so an older one that is late does nothing. */
  private tries = 0;
  private isConnecting = false;
  private readonly timers: Record<"seen" | "ask" | "connect" | "renew" | "typing" | "read" | "send", number | undefined> = {
    seen: undefined, ask: undefined, connect: undefined, renew: undefined, typing: undefined, read: undefined, send: undefined,
  };
  private readonly typingUntil = new Map<string, number>();
  private lastTyping = 0;
  private catching: Promise<void> | null = null;
  private isBehind = false;
  private sending: Promise<void> | null = null;
  private sendFailures = 0;
  private readUpTo = 0;
  /** What the API knows of it. */
  private toldUpTo = 0;
  /** Goes up with each opening and closing, so a late answer of before does nothing. */
  private round = 0;

  constructor(parts: ChatRoomParts) {
    this.parts = parts;
    const { saved } = parts;
    this.state = {
      ...(saved ?? nothingYet),
      // Every chat has a first message. Without one, there are only words that wait.
      isLoaded: (saved?.change ?? 0) > 0,
      problem: null,
      isLoadingOlder: false,
      isLive: false,
      hasLive: true,
      online: [],
      typing: [],
      room: { messages: "enough", photos: "enough" },
      isTrimmed: false,
      isOver: false,
    };
    this.readUpTo = this.toldUpTo = this.state.reads.find(({ personId }) => personId === parts.myId)?.number ?? 0;
  }

  readonly getState = (): ChatRoomState => this.state;
  readonly subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  /** The chat is on the screen now. */
  open(): void {
    if (this.isOpen || this.state.isOver) return;
    this.isOpen = true;
    this.round += 1;
    this.failures = 0;
    void this.look();
    void this.connect();
    this.quietly(this.catchUp());
    this.sendSoon(0);
  }
  /** The internet is back. The old connection can look alive and hear nothing any more. */
  wake(): void {
    if (!this.isOpen) return;
    this.failures = 0;
    this.startAgain();
    this.quietly(this.catchUp());
    this.sendSoon(0);
  }
  /** Another page, or another app on the phone. */
  close(): void {
    if (!this.isOpen) return;
    this.isOpen = false;
    this.round += 1;
    void this.tellRead();
    for (const name of ["seen", "ask", "connect", "renew", "typing", "read"] as const) this.stopTimer(name);
    this.disconnect();
    this.typingUntil.clear();
    this.show({ online: [], typing: [] });
  }
  /** For ever, for example when somebody logs out. */
  stop(): void {
    this.toldUpTo = this.readUpTo;
    this.stopTimer("read");
    this.close();
    clearTimeout(this.timers.send);
    this.round += 1;
    this.listeners.clear();
  }

  /** Brings everything that is new. One question at a time, and another one if something has happened in between. */
  catchUp(): Promise<void> {
    this.isBehind = true;
    this.catching ??= this.ask().finally(() => (this.catching = null));
    return this.catching;
  }
  private async ask(): Promise<void> {
    try {
      while (this.isBehind && !this.state.isOver) {
        this.isBehind = false;
        const { isLoaded, change } = this.state;
        const answer = await this.get(isLoaded ? `?since=${change}` : "");
        this.take(answer, isLoaded);
        if (isLoaded && answer.hasMore) this.isBehind = true;
      }
      if (this.state.problem) this.show({ problem: null });
    } catch (error) {
      this.fail(error);
      throw error;
    }
  }
  /** Fifty more from before. */
  async loadOlder(): Promise<void> {
    const [oldest] = this.state.messages;
    if (this.state.isLoadingOlder || !this.state.hasOlder || !oldest) return;
    this.show({ isLoadingOlder: true });
    try {
      const { messages, hasMore } = await this.get(`?before=${oldest.number}`);
      this.show({ messages: merge(this.state.messages, messages), hasOlder: hasMore }, true);
    } catch (error) {
      this.fail(error);
    } finally {
      this.show({ isLoadingOlder: false });
    }
  }

  // What the person does.

  /** It is on the page at once. Without internet, it waits. */
  send({ text, replyTo = null, todoId = null }: { text: string; replyTo?: Message["replyTo"]; todoId?: string | null }): void {
    const message: WaitingMessage = { id: newId(), text: text.trim(), replyToId: replyTo?.id ?? null, replyTo, todoId, createdAt: new Date().toISOString(), problem: null };
    this.show({ waiting: [...this.state.waiting, message] }, true);
    this.sendSoon(0);
  }
  /** With a form that has the photo in it. Nothing waits here: without internet, this fails. */
  async sendPhoto(form: object): Promise<void> {
    this.takeOne(await this.parts.ask("POST", `${this.path}/photos`, messageSchema, form));
  }
  tryAgain(id: string): void {
    this.show({ waiting: this.state.waiting.map((one) => (one.id === id ? { ...one, problem: null } : one)) }, true);
    this.sendSoon(0);
  }
  forget(id: string): void {
    this.show({ waiting: this.state.waiting.filter((one) => one.id !== id) }, true);
  }
  async edit(id: string, text: string): Promise<void> {
    this.takeOne(await this.parts.ask("PATCH", `${this.path}/messages/${id}`, messageSchema, { text }));
  }
  async remove(id: string): Promise<void> {
    this.takeOne(await this.parts.ask("DELETE", `${this.path}/messages/${id}`, messageSchema));
  }
  async react(id: string, emoji: ReactionEmoji, isOn: boolean): Promise<void> {
    this.takeOne(await this.parts.ask(isOn ? "PUT" : "DELETE", `${this.path}/messages/${id}/reactions/${encodeURIComponent(emoji)}`, messageSchema));
  }
  /** In a sample group, somebody answers the last message. */
  async askSamples(): Promise<void> {
    const { message } = await this.parts.ask("POST", `${this.path}/sample-answer`, sampleAnswerSchema);
    if (message) this.takeOne(message);
  }
  /** Sends a copy to the person who runs Life Pulse. */
  report(id: string): Promise<Reported> {
    return this.parts.ask("POST", `${this.path}/messages/${id}/report`, reportedSchema);
  }
  /** The newest message is on the screen. */
  async read(): Promise<void> {
    const number = this.state.messages.at(-1)?.number ?? 0;
    if (number <= this.readUpTo) return;
    this.readUpTo = number;
    this.show({ reads: withRead(this.state.reads, this.parts.myId, number) }, true);
    // In a busy chat, one answer for some seconds is enough. Each of them counts, and everybody hears it.
    if (this.timers.read === undefined) await this.tellRead();
  }
  private async tellRead(): Promise<void> {
    const before = this.toldUpTo;
    const number = this.readUpTo;
    if (number <= before) return;
    this.toldUpTo = number;
    this.timers.read = setTimeout(() => {
      this.timers.read = undefined;
      void this.tellRead();
    }, seconds(liveTimes.read));
    // The next new message tries it again.
    await this.parts.ask("PUT", `${this.path}/read`, nothingSchema, { number }).catch(() => (this.toldUpTo = this.readUpTo = before));
  }
  /** What was read without internet, if the API does not know it yet. */
  async sendRead(known: number): Promise<void> {
    const number = this.state.reads.find(({ personId }) => personId === this.parts.myId)?.number ?? 0;
    if (number > known) await this.parts.ask("PUT", `${this.path}/read`, nothingSchema, { number });
  }
  /** Tells the others, but not with each letter. */
  typing(): void {
    if (Date.now() - this.lastTyping < seconds(liveTimes.typing) || !this.state.isLive || this.state.online.length === 0) return;
    this.lastTyping = Date.now();
    this.parts.ask("POST", `${this.path}/typing`, nothingSchema).catch(() => undefined);
  }

  /** Sends what waits, in its order. Something that the API does not want stays, and the others go past it. */
  sendWaiting(): Promise<void> {
    this.sending ??= this.sendAll().finally(() => (this.sending = null));
    return this.sending;
  }
  private async sendAll(): Promise<void> {
    for (;;) {
      const next = this.state.waiting.find(({ problem }) => problem === null);
      if (!next || this.state.isOver) return;
      const { id, text, replyToId, todoId } = next;
      try {
        const message = await this.parts.ask("POST", `${this.path}/messages`, messageSchema, { id, text, replyToId, todoId });
        this.sendFailures = 0;
        this.takeOne(message, { waiting: this.state.waiting.filter((one) => one.id !== id), problem: null });
      } catch (error) {
        if (isTemporary(error)) {
          this.sendFailures += 1;
          this.fail(error);
          this.sendSoon(pauses[Math.min(this.sendFailures, pauses.length - 1)]!);
          throw error;
        }
        // It can also be only the id that is taken, so this asks for the group itself.
        if ((error as ApiError).code === "not_found") await this.catchUp().catch(() => undefined);
        if (this.state.isOver) return;
        this.show({ waiting: this.state.waiting.map((one) => (one.id === id ? { ...one, problem: messageOf(error) } : one)) }, true);
      }
    }
  }
  private sendSoon(pause: number): void {
    clearTimeout(this.timers.send);
    if (this.state.waiting.length > 0) this.timers.send = setTimeout(() => this.quietly(this.sendWaiting()), pause);
  }

  // What comes from others.

  private async look(): Promise<void> {
    const { round } = this;
    try {
      const { online, reads, change, isLive, room } = await this.parts.ask("POST", `${this.path}/seen`, seenSchema);
      if (round !== this.round) return;
      this.show({ online, reads: withRead(reads, this.parts.myId, this.readUpTo), room, hasLive: isLive }, true);
      if (change > this.state.change) this.quietly(this.catchUp());
      // There is room for live messages again, for example on the next day.
      if (isLive && !this.connection && !this.isConnecting && this.timers.connect === undefined) void this.connect();
      if (!isLive) this.disconnect();
    } catch (error) {
      if (round !== this.round) return;
      this.endIfOver(error);
    }
    if (round === this.round && this.isOpen) this.timers.seen = setTimeout(() => void this.look(), seconds(liveTimes.seen));
  }

  private async connect(): Promise<void> {
    const { round } = this;
    const turn = (this.tries += 1);
    const isOld = () => round !== this.round || turn !== this.tries;
    this.isConnecting = true;
    this.stopTimer("connect");
    this.askFromTimeToTime();
    try {
      const { live } = await this.parts.ask("POST", `${this.path}/channel`, channelSchema);
      if (isOld() || !live) return;
      this.disconnect();
      const connection = this.parts.openLive(live, {
        onOpen: () => {
          if (this.connection !== connection) return;
          this.failures = 0;
          this.stopTimer("ask");
          this.show({ isLive: true });
          // Something can have come between the last question and now.
          this.quietly(this.catchUp());
        },
        onEvent: (event, data) => this.connection === connection && this.hear(event, data),
        onEnd: () => {
          if (this.connection !== connection) return;
          this.disconnect();
          this.connectLater();
        },
      });
      this.connection = connection;
      this.channel = live.channel;
      this.renewBefore(live.expiresAt);
    } catch (error) {
      if (isOld() || this.endIfOver(error)) return;
      this.connectLater();
    } finally {
      if (turn === this.tries) this.isConnecting = false;
    }
  }
  private connectLater(): void {
    if (!this.isOpen) return;
    this.askFromTimeToTime();
    const pause = pauses[Math.min(this.failures, pauses.length - 1)]!;
    this.failures += 1;
    this.timers.connect = setTimeout(() => void this.connect(), pause);
  }
  private disconnect(): void {
    const { connection } = this;
    this.connection = null;
    this.channel = null;
    clearTimeout(this.timers.renew);
    connection?.close();
    if (this.state.isLive) this.show({ isLive: false });
    if (this.isOpen) this.askFromTimeToTime();
  }
  private renewBefore(expiresAt: string): void {
    clearTimeout(this.timers.renew);
    // A minute before. With a wrong clock, at least not all the time.
    const pause = Math.max(new Date(expiresAt).getTime() - Date.now() - seconds(60), seconds(30));
    this.timers.renew = setTimeout(() => void this.renew(), Math.min(pause, seconds(9 * 60)));
  }
  private async renew(): Promise<void> {
    const { round, connection } = this;
    try {
      const { live } = await this.parts.ask("POST", `${this.path}/channel`, channelSchema);
      if (round !== this.round || connection !== this.connection || !connection) return;
      if (live?.channel !== this.channel) return this.startAgain();
      connection.renew(live.token);
      this.renewBefore(live.expiresAt);
    } catch (error) {
      if (round !== this.round || this.endIfOver(error)) return;
      this.startAgain();
    }
  }
  private startAgain(): void {
    this.disconnect();
    void this.connect();
  }

  private hear(event: string, data: unknown): void {
    const parsed = liveEvents[event as LiveEvent]?.safeParse(data);
    // A newer API can say things that this app does not know yet.
    if (!parsed?.success) return;
    const { change } = this.state;
    const known = parsed.data as { message?: Message; last?: number; personId?: string; number?: number };
    if (event === "message") {
      const message = known.message!;
      this.stopTyping(message.author?.id);
      if (message.change <= change) return;
      // Only the very next one. Otherwise something is missing, and the API knows what.
      if (message.change === change + 1 && known.last === message.change && this.state.isLoaded) {
        // It says nothing about how far the chat goes back.
        this.take({ messages: [message], change: message.change, hasMore: false, firstNumber: 0 }, true);
      } else this.quietly(this.catchUp());
    }
    if (event === "news") this.quietly(this.catchUp());
    if (event === "read") this.show({ reads: withRead(this.state.reads, known.personId!, known.number!) }, true);
    if (event === "typing" && known.personId !== this.parts.myId) this.startTyping(known.personId!);
    if (event === "moved") this.startAgain();
  }

  private startTyping(id: string): void {
    this.typingUntil.set(id, Date.now() + seconds(liveTimes.typingShown));
    this.showTyping();
  }
  private stopTyping(id: string | undefined): void {
    if (id && this.typingUntil.delete(id)) this.showTyping();
  }
  private stopTimer(name: keyof typeof this.timers): void {
    clearTimeout(this.timers[name]);
    this.timers[name] = undefined;
  }
  private showTyping(): void {
    const now = Date.now();
    for (const [id, until] of this.typingUntil) if (until <= now) this.typingUntil.delete(id);
    this.show({ typing: [...this.typingUntil.keys()] });
    clearTimeout(this.timers.typing);
    if (this.typingUntil.size > 0) this.timers.typing = setTimeout(() => this.showTyping(), Math.min(...this.typingUntil.values()) - now + 50);
  }

  private askFromTimeToTime(): void {
    // Each new try to connect comes by here, and it must not put off the next question.
    if (this.timers.ask !== undefined) return;
    this.timers.ask = setTimeout(() => {
      this.timers.ask = undefined;
      if (!this.isOpen || this.state.isLive) return;
      this.quietly(this.catchUp());
      this.askFromTimeToTime();
    }, seconds(liveTimes.ask));
  }

  // Putting it together.

  /** One that the person has just changed. Others can have done something in between, so the app stays where it was and asks. */
  private takeOne(message: Message, more: Partial<ChatRoomState> = {}): void {
    const { change, isLoaded } = this.state;
    const isNext = isLoaded && message.change === change + 1;
    this.show({ ...more, messages: merge(this.state.messages, [message]), ...(isNext && { change: message.change }) }, true);
    if (!isNext && message.change > change) this.quietly(this.catchUp());
  }
  /** `isNews` is for what has changed since. Otherwise these are the newest ones, and they come first. */
  private take({ messages, change, hasMore, firstNumber }: Messages, isNews: boolean): void {
    const [oldest] = this.state.messages;
    // What has changed far above is loaded when somebody goes there.
    const shown = isNews && this.state.hasOlder && oldest ? messages.filter(({ number }) => number >= oldest.number) : messages;
    const all = merge(this.state.messages, shown).filter(({ number }) => number >= firstNumber);
    // An own message can come back before the API has answered that it was sent. Nobody should see it twice.
    const waiting = this.state.waiting.filter(({ id }) => !messages.some((one) => one.id === id));
    this.show(
      { messages: all, waiting, change: Math.max(change, this.state.change), isLoaded: true, isTrimmed: firstNumber === 0 ? this.state.isTrimmed : firstNumber > 1, hasOlder: isNews ? this.state.hasOlder && (all[0]?.number ?? 0) > firstNumber : hasMore },
      true,
    );
    if (isNews && messages.some(({ kind }) => kind === "notice")) this.parts.onGroupChanged?.();
  }

  private fail(error: unknown): void {
    if (!this.endIfOver(error)) this.show({ problem: error instanceof ApiError ? error : new ApiError("internal_error", "This did not work. Please try again in a minute.") });
  }
  private endIfOver(error: unknown): boolean {
    if (!(error instanceof ApiError) || error.code !== "not_found") return false;
    this.close();
    this.show({ isOver: true });
    this.parts.onOver?.();
    return true;
  }
  /** The state already says what went wrong. */
  private quietly(work: Promise<void>): void {
    work.catch(() => undefined);
  }
  private get(question: string): Promise<Messages> {
    return this.parts.ask("GET", `${this.path}/messages${question}`, messagesSchema);
  }
  private get path(): string {
    return `/groups/${this.parts.groupId}`;
  }
  private show(change: Partial<ChatRoomState>, isToSave = false): void {
    this.state = { ...this.state, ...change };
    if (isToSave) {
      const { messages, change: last, hasOlder, reads, waiting } = this.state;
      this.parts.onSave?.({ messages, change: last, hasOlder, reads, waiting });
    }
    for (const listener of this.listeners) listener();
  }
}

/** Each message once, in the order of its place. Of two, the one that was changed later stays. */
function merge(before: Message[], more: Message[]): Message[] {
  const all = new Map(before.map((message) => [message.id, message]));
  for (const message of more) if (message.change >= (all.get(message.id)?.change ?? 0)) all.set(message.id, message);
  return [...all.values()].sort((a, b) => a.number - b.number);
}

/** Never back, because answers can overtake each other. */
function withRead(reads: Seen["reads"], personId: string, number: number): Seen["reads"] {
  const before = reads.find((one) => one.personId === personId);
  if (!before) return [...reads, { personId, number }];
  return number <= before.number ? reads : reads.map((one) => (one.personId === personId ? { personId, number } : one));
}

/** Worth another try without asking the person. */
export const isTemporary = (error: unknown): boolean => !(error instanceof ApiError) || ["no_connection", "internal_error", "not_signed_in", "update_required"].includes(error.code);
/** With a wrong field, its own words say more. */
const messageOf = (error: unknown): string => (error instanceof ApiError && Object.values(error.fields)[0]) || (error instanceof Error ? error.message : "This did not work.");

/** So long after a message, a sample person answers. */
export const samplesAnswerAfter = 2500;
/** The message that a sample person should answer now, or `null`. The API has the last word. */
export function messageForSamples({ isSample, members }: Group, { messages, waiting, isLoaded }: ChatRoomState, myId: string): string | null {
  const last = messages.at(-1);
  // With a guest in the group, the real people talk alone.
  const isAlone = members.every(({ id, kind }) => id === myId || kind === "sample");
  return isSample && isAlone && isLoaded && waiting.length === 0 && last?.author?.id === myId && last.kind !== "notice" && !last.isDeleted ? last.id : null;
}
