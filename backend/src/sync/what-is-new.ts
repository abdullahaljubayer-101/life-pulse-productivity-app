import { keyOfRow, type RowKind, type Rows, type SyncAnswer } from "@life-pulse/shared";
import type { Repositories } from "../ports/database.ts";
import type { Changed } from "../ports/sync-repository.ts";
import { changedRows } from "./changed-rows.ts";
import { nothing, parts, writeCursor, type Cursor, type Part } from "./sync-cursor.ts";

type News = Omit<SyncAnswer, "now" | "results">;

/** How many of one kind go into one answer. A to-do with long notes is much bigger than everything else. */
const mostOf = (part: Part) => (part === "todos" ? 300 : 1000);

/** Everything of this person that is new for a phone, or the next part of it. */
export async function whatIsNew(own: Repositories, ownerId: string, known: Cursor | null): Promise<News> {
  // Asked first. What changes from now on has a higher version, and comes the next time.
  const { version, prunedVersion } = await own.sync.state(ownerId);
  const { from, rest } = known && canGoOn(known, version, prunedVersion) ? known : { from: nothing, rest: null };
  const to = rest?.to ?? version;
  const news: News = {
    isWhole: from === nothing,
    rows: { categories: [], projects: [], todos: [], habits: [], habitDays: [], entries: [], budgets: [] },
    deleted: [],
    cursor: writeCursor({ from: to, rest: null }),
    hasMore: false,
  };
  if (from === to) return news;

  const first = rest?.part ?? "categories";
  for (const part of parts.slice(parts.indexOf(first))) {
    const changed = { from, to, after: (part === first && rest?.after) || "", limit: mostOf(part) };
    const keys = part === "deleted" ? await addDeleted(news, own, ownerId, changed) : await addRows(news, part, own, ownerId, changed);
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

async function addRows<Kind extends RowKind>({ rows }: News, kind: Kind, own: Repositories, ownerId: string, changed: Changed): Promise<string[]> {
  const found = await changedRows[kind](own, ownerId, changed);
  (rows[kind] as Rows[Kind][]).push(...found);
  return found.map((row) => keyOfRow[kind](row));
}

async function addDeleted(news: News, own: Repositories, ownerId: string, changed: Changed): Promise<string[]> {
  if (news.isWhole) return [];
  news.deleted = await own.sync.listDeletions(ownerId, changed);
  return news.deleted.map(({ kind, key }) => `${kind} ${key}`);
}
