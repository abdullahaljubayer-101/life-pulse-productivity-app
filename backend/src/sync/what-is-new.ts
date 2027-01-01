import { createHash } from "node:crypto";
import { keyOfRow, rowKinds, type GroupNews, type GroupRow, type KnownGroups, type RowKind, type Rows, type SyncAnswer } from "@life-pulse/shared";
import { toGroup } from "../groups/group-answers.ts";
import type { Repositories } from "../ports/database.ts";
import type { OwnGroup } from "../ports/group-repository.ts";
import type { Changed } from "../ports/sync-repository.ts";
import { changedRows, changedRowsOfGroup } from "./changed-rows.ts";
import { nothing, readCursor, writeCursor, type Cursor, type Part } from "./sync-cursor.ts";

interface News {
  isWhole: boolean;
  /** Not in the middle of a long one. */
  isStart: boolean;
  rows: Partial<AllRows>;
  deleted: SyncAnswer["deleted"];
  cursor: string;
  hasMore: boolean;
}
type AllRows = { [Kind in RowKind]: Rows[Kind][] };
type Readers = { [Kind in RowKind]?: (own: Repositories, ownerId: string, changed: Changed) => Promise<Rows[Kind][]> };

/** How many of one kind go into one answer. A to-do with long notes is much bigger than everything else. */
const mostOf = (part: Part) => (part === "todos" ? mostTodos : 1000);
const mostTodos = 300;

/** Everything of this person that is new for a phone, or the next part of it. */
export async function whatIsNew(own: Repositories, personId: string, known: Cursor | null): Promise<Omit<SyncAnswer, "now" | "results">> {
  const { rows, isWhole, deleted, cursor, hasMore } = await newsOf(own, personId, known, changedRows);
  const list = <Kind extends RowKind>(kind: Kind) => rows[kind] ?? [];
  return {
    isWhole,
    deleted,
    cursor,
    hasMore,
    rows: {
      categories: list("categories"),
      projects: list("projects"),
      todos: list("todos"),
      habits: list("habits"),
      habitDays: list("habitDays"),
      entries: list("entries"),
      budgets: list("budgets"),
    },
  };
}

/** The same for all groups of this person. When one answer is full, the other groups only say that they are there. */
export async function whatIsNewInGroups(own: Repositories, personId: string, known: KnownGroups): Promise<{ groups: GroupNews[]; hasMore: boolean }> {
  const all = await own.groups.listOwn(personId);
  const news = new Map<string, News>();
  let count = 0;
  for (const { id } of all) {
    if (count >= mostTodos) break;
    const before = known.find((one) => one.id === id)?.cursor ?? null;
    const found = await newsOf(own, id, readCursor(before), changedRowsOfGroup);
    count += (found.rows.projects?.length ?? 0) + (found.rows.todos?.length ?? 0) + found.deleted.length;
    news.set(id, found);
  }
  // After the rows, so everybody who stands at one of them has a name.
  const rows = await groupRows(own, personId, all);
  const groups = rows.map((row): GroupNews => {
    const [before, found] = [known.find(({ id }) => id === row.id), news.get(row.id)];
    const version = createHash("sha256").update(JSON.stringify(row)).digest("hex").slice(0, 16);
    return {
      id: row.id,
      row: before?.version === version ? null : row,
      version,
      isWhole: found ? found.isWhole && found.isStart : false,
      rows: { projects: found?.rows.projects ?? [], todos: found?.rows.todos ?? [] },
      deleted: found?.deleted ?? [],
      cursor: found?.cursor ?? before?.cursor ?? null,
    };
  });
  return { groups, hasMore: news.size < all.length || [...news.values()].some(({ hasMore }) => hasMore) };
}

async function groupRows({ groups }: Repositories, personId: string, all: OwnGroup[]): Promise<GroupRow[]> {
  const ids = all.map(({ id }) => id);
  const [members, others] = [await groups.listMembers(ids), await groups.listOthers(ids)];
  return all.map((group) => ({
    ...toGroup(group, members),
    myId: personId,
    others: others.filter(({ groupId }) => groupId === group.id).map(({ id, name }) => ({ id, name })),
  }));
}

/** What is new in one list: the one of a person, or the one of a group. */
async function newsOf(own: Repositories, ownerId: string, known: Cursor | null, readers: Readers): Promise<News> {
  // Asked first. What changes from now on has a higher version, and comes the next time.
  const { version, prunedVersion } = await own.sync.state(ownerId);
  const { from, rest } = known && canGoOn(known, version, prunedVersion) ? known : { from: nothing, rest: null };
  const to = rest?.to ?? version;
  const news: News = { isWhole: from === nothing, isStart: rest === null, rows: {}, deleted: [], cursor: writeCursor({ from: to, rest: null }), hasMore: false };
  if (from === to) return news;

  // The last part has the marks of what is gone.
  const parts: Part[] = [...rowKinds.filter((kind) => readers[kind]), "deleted"];
  const first = rest?.part ?? parts[0]!;
  for (const part of parts.slice(parts.indexOf(first))) {
    const changed = { from, to, after: (part === first && rest?.after) || "", limit: mostOf(part) };
    const keys = part === "deleted" ? await addDeleted(news, own, ownerId, changed) : await addRows(news, part, own, ownerId, changed, readers);
    if (keys.length === changed.limit) return { ...news, cursor: writeCursor({ from, rest: { to, part, after: keys.at(-1)! } }), hasMore: true };
  }
  return news;
}

function canGoOn({ from, rest }: Cursor, version: number, prunedVersion: number): boolean {
  // Somebody who starts does not need to know what is gone.
  if (from !== nothing && from < prunedVersion) return false;
  // The phone knows more than the database, for example after a backup was put back.
  return (rest?.to ?? from) <= version;
}

async function addRows<Kind extends RowKind>({ rows }: News, kind: Kind, own: Repositories, ownerId: string, changed: Changed, readers: Readers): Promise<string[]> {
  const found = (await (readers[kind] as NonNullable<Readers[Kind]>)(own, ownerId, changed));
  (rows as Record<RowKind, Rows[Kind][]>)[kind] = found;
  return found.map((row) => keyOfRow[kind](row));
}

async function addDeleted(news: News, own: Repositories, ownerId: string, changed: Changed): Promise<string[]> {
  if (news.isWhole) return [];
  news.deleted = await own.sync.listDeletions(ownerId, changed);
  return news.deleted.map(({ kind, key }) => `${kind} ${key}`);
}
