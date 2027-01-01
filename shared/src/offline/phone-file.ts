import type { Blocked } from "../blocks.ts";
import type { Change } from "./changes.ts";
import type { Profile } from "../account.ts";
import type { SavedChat, WaitingMessage } from "../chat-room.ts";
import type { Chat } from "../chat.ts";
import { emptyPlanData, putRow, type PlanData } from "./plan-data.ts";
import { keyOfRow, rowKinds, sharedKinds, type GroupRow, type RowKind, type Rows } from "./rows.ts";
import type { KnownGroups, SyncAnswer } from "./sync.ts";

/** The database of the phone, as far as this app uses it. The tests give another one that works in the same way. */
export interface Sql {
  run(text: string, ...values: (string | number | null)[]): void;
  all<Row>(text: string, ...values: (string | number | null)[]): Row[];
  /** Completely or not at all, also when the phone stops in the middle. */
  inOneStep(work: () => void): void;
  close(): void;
}

/** One change on the waiting list. */
export interface Waiting {
  /** Its place on the list. Later ones have a bigger number. */
  place: number;
  change: Change;
  /** How often the API had a problem with it. */
  failures: number;
}
/** Something that could not be saved, with the later changes that need it. */
export interface NotSaved {
  /** The id of the first change. */
  id: string;
  /** What went wrong, in short. */
  code: string;
  /** Why, in the words of the API. */
  message: string;
  changes: Change[];
}

/** A group, and how far the phone is with it. Without a `row`, the phone has only a first part of it. */
interface SavedGroup {
  row: GroupRow | null;
  cursor: string | null;
  version: string | null;
}
/** Rows that were written before there were groups do not say that they have none. */
const inNoGroup: { [Kind in RowKind]?: Partial<Rows[Kind]> } = {
  projects: { groupId: null, sharedBy: null },
  todos: { groupId: null, addedBy: null, assigneeId: null, completedBy: null },
};

/** What one talk with the API has changed. All of it is written in one step. */
export interface Talk {
  /** In the order in which they came. */
  answers: SyncAnswer[];
  /** Places on the waiting list that are empty now. */
  done: number[];
  failed: number[];
  notSaved: NotSaved[];
}

interface Rescued {
  personId: string | null;
  profile: Profile | null;
  waiting: Change[];
  notSaved: NotSaved[];
  messages: WaitingInGroup[];
  blocks: WaitingBlock[];
}
interface WaitingInGroup {
  groupId: string;
  message: WaitingMessage;
}

export interface SavedBlocks {
  /** `null` until the API has said for the first time whom the person has blocked. */
  blocked: Blocked[] | null;
  waiting: WaitingBlock[];
}
/** What the API does not know yet. Each person is there once, with what was chosen last. */
export interface WaitingBlock {
  person: Blocked;
  isBlocked: boolean;
}
const readWaitingBlocks = (text: string | null) => JSON.parse(text ?? "[]") as WaitingBlock[];

/** SQLite says this only when the file itself is broken. A full disk or a file that is locked has other words. */
export const isBrokenFile = (error: unknown): boolean => /not a database|malformed/i.test(String(error));

/** What can still be read of a broken file. Each part is tried alone. */
export function rescue(sql: Sql): Rescued {
  const attempt = <Result>(work: () => Result, otherwise: Result): Result => {
    try {
      return work();
    } catch {
      return otherwise;
    }
  };
  const fact = (name: string) => attempt(() => sql.all<{ value: string }>("select value from facts where name = ?", name)[0]?.value ?? null, null);
  return {
    personId: fact("person"),
    profile: attempt(() => JSON.parse(fact("profile") ?? "null") as Profile | null, null),
    waiting: attempt(() => sql.all<{ change: string }>("select change from waiting order by place").map(({ change }) => JSON.parse(change) as Change), []),
    notSaved: attempt(() => readNotSaved(sql), []),
    messages: attempt(() => readMessages(sql), []),
    blocks: attempt(() => readWaitingBlocks(fact("waiting_blocks")), []),
  };
}
const readMessages = (sql: Sql): WaitingInGroup[] =>
  sql
    .all<{ group_id: string; message: string }>("select group_id, message from waiting_messages order by place")
    .map(({ group_id, message }) => ({ groupId: group_id, message: JSON.parse(message) as WaitingMessage }));
const readNotSaved = (sql: Sql): NotSaved[] =>
  sql
    .all<Omit<NotSaved, "changes"> & { changes: string }>("select id, code, message, changes from not_saved order by place")
    .map(({ changes, ...one }) => ({ ...one, changes: JSON.parse(changes) as Change[] }));

/** A row of the person has no group. And what goes from one list to another is gone here and new there, in any order. */
const ofList = "json_extract(row, '$.groupId') is ?";

const layout = 1;
const tables = `
  create table if not exists facts (name text primary key, value text not null) without rowid;
  create table if not exists saved (kind text not null, key text not null, row text not null, primary key (kind, key)) without rowid;
  create table if not exists waiting (place integer primary key autoincrement, change text not null, failures integer not null default 0);
  create table if not exists not_saved (place integer primary key autoincrement, id text not null, code text not null, message text not null, changes text not null);
  create table if not exists chats (group_id text primary key, chat text not null) without rowid;
  create table if not exists waiting_messages (place integer primary key autoincrement, group_id text not null, message text not null)`;

/**
 * Everything that the phone keeps of one person: what the API has said, what waits for the internet, and what could not
 * be saved. The file knows whose it is, so nothing in it is ever shown or sent for somebody else.
 */
export class PhoneFile {
  private readonly sql: Sql;

  constructor(sql: Sql) {
    this.sql = sql;
    // A change is on the disk before the page shows it, so it is still there when the phone stops at that moment. What is
    // deleted is overwritten, and not only forgotten.
    sql.all("pragma journal_mode = wal");
    sql.run("pragma synchronous = full");
    sql.run("pragma secure_delete = on");
    for (const table of tables.split(";")) sql.run(table);
    sql.run(`pragma user_version = ${layout}`);
    const [answer] = sql.all<{ quick_check: string }>("pragma quick_check(1)");
    if (answer?.quick_check !== "ok") throw new Error(`The file is malformed: ${answer?.quick_check}`);
  }

  /**
   * Takes over what an older file has not sent. Only for one that is broken: everything else comes back from the API,
   * but these changes are nowhere else.
   */
  takeOver({ personId, profile, waiting, notSaved, messages, blocks }: Rescued): void {
    this.sql.inOneStep(() => {
      if (personId) this.setFact("person", personId);
      if (profile) this.setFact("profile", JSON.stringify(profile));
      for (const change of waiting) this.sql.run("insert into waiting (change) values (?)", JSON.stringify(change));
      for (const one of notSaved) this.insertNotSaved(one);
      for (const one of messages) this.insertMessage(one);
      this.setFact("waiting_blocks", JSON.stringify(blocks));
    });
  }

  get personId(): string | null {
    return this.fact("person");
  }
  /** Who it is, for a start without internet. `null` after the login has ended. */
  get profile(): Profile | null {
    const text = this.fact("profile");
    return text === null ? null : (JSON.parse(text) as Profile);
  }
  /** `null` until the API has given everything once. */
  get cursor(): string | null {
    return this.fact("cursor");
  }
  /** How many milliseconds the clock of the server is ahead. `null` until it has answered once. */
  get clockDifference(): number | null {
    const text = this.fact("clock");
    return text === null ? null : Number(text);
  }
  saveClockDifference(difference: number): void {
    this.setFact("clock", String(Math.round(difference)));
  }
  /** All changes that the API does not have yet, also the ones that it has refused. */
  countUnsent(): number {
    return this.waiting().length + this.notSaved().reduce((sum, { changes }) => sum + changes.length, 0) + readMessages(this.sql).length + this.blocks().waiting.length;
  }

  saveProfile(profile: Profile): void {
    this.sql.inOneStep(() => {
      this.setFact("person", profile.id);
      this.setFact("profile", JSON.stringify(profile));
    });
  }

  saved(): PlanData {
    const data = emptyPlanData();
    for (const { kind, row } of this.sql.all<{ kind: RowKind | "groups"; row: string }>("select kind, row from saved")) {
      if (kind === "groups") {
        const group = (JSON.parse(row) as SavedGroup).row;
        if (group) data.groups.set(group.id, group);
      } else {
        putRow(data, kind, { ...inNoGroup[kind], ...(JSON.parse(row) as Rows[RowKind]) });
      }
    }
    return data;
  }
  knownGroups(): KnownGroups {
    const rows = this.sql.all<{ key: string; row: string }>("select key, row from saved where kind = 'groups' order by key");
    return rows.map(({ key, row }) => {
      const { cursor, version } = JSON.parse(row) as SavedGroup;
      return { id: key, cursor, version };
    });
  }
  waiting(): Waiting[] {
    const rows = this.sql.all<{ place: number; change: string; failures: number }>("select place, change, failures from waiting order by place");
    return rows.map(({ place, change, failures }) => ({ place, failures, change: JSON.parse(change) as Change }));
  }
  notSaved(): NotSaved[] {
    return readNotSaved(this.sql);
  }

  /** What the phone keeps of each chat. Without a login, these are only the messages that wait. */
  chats(): { groupId: string; chat: SavedChat }[] {
    const rows = this.sql.all<{ group_id: string; chat: string }>("select group_id, chat from chats order by group_id");
    const all = new Map(rows.map(({ group_id, chat }) => [group_id, { ...(JSON.parse(chat) as Omit<SavedChat, "waiting">), waiting: [] as WaitingMessage[] }]));
    for (const { groupId, message } of readMessages(this.sql)) {
      const chat = all.get(groupId) ?? { messages: [], change: 0, hasOlder: false, reads: [], waiting: [] };
      all.set(groupId, { ...chat, waiting: [...chat.waiting, message] });
    }
    return [...all].map(([groupId, chat]) => ({ groupId, chat }));
  }
  saveChat(groupId: string, { waiting, ...chat }: SavedChat): void {
    this.sql.inOneStep(() => {
      if (chat.change > 0) this.sql.run("insert or replace into chats (group_id, chat) values (?, ?)", groupId, JSON.stringify(chat));
      this.sql.run("delete from waiting_messages where group_id = ?", groupId);
      for (const message of waiting) this.insertMessage({ groupId, message });
    });
  }
  forgetChat(groupId: string): void {
    this.sql.inOneStep(() => {
      this.sql.run("delete from chats where group_id = ?", groupId);
      this.sql.run("delete from waiting_messages where group_id = ?", groupId);
    });
  }
  /** How many messages are new in each group, as the API has said it last. */
  chatList(): Chat[] {
    return JSON.parse(this.fact("chats") ?? "[]") as Chat[];
  }
  saveChatList(chats: Chat[]): void {
    this.setFact("chats", JSON.stringify(chats));
  }
  blocks(): SavedBlocks {
    return { blocked: JSON.parse(this.fact("blocked") ?? "null") as Blocked[] | null, waiting: readWaitingBlocks(this.fact("waiting_blocks")) };
  }
  saveBlocks({ blocked, waiting }: SavedBlocks): void {
    this.sql.inOneStep(() => {
      this.setFact("blocked", JSON.stringify(blocked));
      this.setFact("waiting_blocks", JSON.stringify(waiting));
    });
  }

  /** Puts changes at the end of the waiting list. */
  addWaiting(changes: Change[], instead?: NotSaved): void {
    this.sql.inOneStep(() => {
      if (instead) this.sql.run("delete from not_saved where id = ?", instead.id);
      for (const change of changes) this.sql.run("insert into waiting (change) values (?)", JSON.stringify(change));
    });
  }
  removeNotSaved({ id }: NotSaved): void {
    this.sql.run("delete from not_saved where id = ?", id);
  }

  /** The answer and the shorter waiting list belong together. With only one of them, a tap could count twice or never. */
  saveTalk({ answers, done, failed, notSaved }: Talk): void {
    this.sql.inOneStep(() => {
      this.sql.run("delete from waiting where place in (select value from json_each(?))", JSON.stringify(done));
      this.sql.run("update waiting set failures = failures + 1 where place in (select value from json_each(?))", JSON.stringify(failed));
      for (const one of notSaved) this.insertNotSaved(one);
      if (answers[0]?.isWhole) this.sql.run(`delete from saved where kind <> 'groups' and ${ofList}`, null);
      for (const { rows, deleted, cursor, groups } of answers) {
        for (const kind of rowKinds) this.putRows(kind, rows[kind]);
        for (const { kind, key } of deleted) {
          this.sql.run(`delete from saved where kind = ? and key = ? and ${ofList}`, kind, key, null);
          // The days go with their habit.
          if (kind === "habits") this.sql.run("delete from saved where kind = 'habitDays' and key like ?", `${key} %`);
        }
        this.setFact("cursor", cursor);
        if (groups) this.saveGroups(groups);
      }
    });
  }
  private saveGroups(groups: NonNullable<SyncAnswer["groups"]>): void {
    const ids = new Set(groups.map(({ id }) => id));
    for (const { id } of this.knownGroups()) {
      if (ids.has(id)) continue;
      this.sql.run(`delete from saved where ${ofList}`, id);
      this.sql.run("delete from saved where kind = 'groups' and key = ?", id);
    }
    for (const { id, row, version, isWhole, rows, deleted, cursor } of groups) {
      if (isWhole) this.sql.run(`delete from saved where ${ofList}`, id);
      for (const kind of sharedKinds) this.putRows(kind, rows[kind]);
      for (const { kind, key } of deleted) this.sql.run(`delete from saved where kind = ? and key = ? and ${ofList}`, kind, key, id);
      const [before] = this.sql.all<{ row: string }>("select row from saved where kind = 'groups' and key = ?", id);
      const known = before ? (JSON.parse(before.row) as SavedGroup) : null;
      const saved: SavedGroup = { row: row ?? known?.row ?? null, cursor, version };
      this.sql.run("insert or replace into saved (kind, key, row) values ('groups', ?, ?)", id, JSON.stringify(saved));
    }
  }
  /** One statement for all rows, because thousands of them would take a while. */
  private putRows<Kind extends RowKind>(kind: Kind, rows: Rows[Kind][]): void {
    if (rows.length === 0) return;
    const all = rows.map((row) => [keyOfRow[kind](row), JSON.stringify(row)]);
    this.sql.run(
      "insert or replace into saved (kind, key, row) select ?, json_extract(value, '$[0]'), json_extract(value, '$[1]') from json_each(?)",
      kind,
      JSON.stringify(all),
    );
  }

  /** The login has ended by itself. Only what the API does not have yet stays, and nobody sees it. */
  forgetAllButUnsent(): void {
    this.sql.inOneStep(() => {
      this.sql.run("delete from saved");
      this.sql.run("delete from chats");
      this.sql.run("delete from facts where name not in ('person', 'waiting_blocks')");
    });
    this.sql.all("pragma wal_checkpoint(truncate)");
    this.sql.run("vacuum");
  }

  close(): void {
    this.sql.close();
  }

  private insertNotSaved({ id, code, message, changes }: NotSaved): void {
    this.sql.run("insert into not_saved (id, code, message, changes) values (?, ?, ?, ?)", id, code, message, JSON.stringify(changes));
  }
  private insertMessage({ groupId, message }: WaitingInGroup): void {
    this.sql.run("insert into waiting_messages (group_id, message) values (?, ?)", groupId, JSON.stringify(message));
  }
  private fact(name: string): string | null {
    return this.sql.all<{ value: string }>("select value from facts where name = ?", name)[0]?.value ?? null;
  }
  private setFact(name: string, value: string): void {
    this.sql.run("insert or replace into facts (name, value) values (?, ?)", name, value);
  }
}
