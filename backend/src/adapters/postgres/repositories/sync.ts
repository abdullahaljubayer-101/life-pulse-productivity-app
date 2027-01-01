import { sql, type Kysely } from "kysely";
import type { RowKind } from "@life-pulse/shared";
import type { Changed, SyncRepository } from "../../../ports/sync-repository.ts";
import { schemaName, type Tables } from "../schema.ts";

/** The key of a row as text. The alphabet of a language has another order, so it has none. */
export const plainText = (key: ReturnType<typeof sql>) => sql<string>`((${key}) collate "C")`;
export const isChanged = (table: string, key: ReturnType<typeof sql>, { from, to, after }: Changed) => {
  const version = sql.ref(`${table}.version`);
  return sql<boolean>`(${version} > ${from} and ${version} <= ${to} and ${plainText(key)} > ${after})`;
};
export const idOf = (table: string) => sql`${sql.ref(`${table}.id`)}::text`;

export function createSyncRepository(db: Kysely<Tables>): SyncRepository {
  const markKey = sql`kind || ' ' || row_key`;

  return {
    async state(ownerId) {
      const row = await db.selectFrom("sync_counters").select(["version", "pruned_version"]).where("owner_id", "=", ownerId).executeTakeFirst();
      return { version: Number(row?.version ?? 0), prunedVersion: Number(row?.pruned_version ?? 0) };
    },

    async listDeletions(ownerId, changed) {
      const rows = await db
        .selectFrom("sync_deletions")
        .select(["kind", "row_key"])
        .where("owner_id", "=", ownerId)
        .where(isChanged("sync_deletions", markKey, changed))
        .orderBy(plainText(markKey))
        .limit(changed.limit)
        .execute();
      return rows.map(({ kind, row_key }) => ({ kind: kind as RowKind, key: row_key }));
    },

    async takeTurn(ownerId) {
      await sql`select ${sql.id(schemaName, "next_version")}(${ownerId})`.execute(db);
    },

    async remember(userId, changeId, now) {
      const added = await db
        .insertInto("sync_changes")
        .values({ user_id: userId, change_id: changeId, applied_at: now })
        .onConflict((conflict) => conflict.doNothing())
        .returning("change_id")
        .execute();
      return added.length > 0;
    },

    async forgetChanges(before) {
      const { numDeletedRows } = await db.deleteFrom("sync_changes").where("applied_at", "<", before).executeTakeFirst();
      return Number(numDeletedRows);
    },

    async forgetDeletions(before) {
      const table = (name: string) => sql.id(schemaName, name);
      const { rows } = await sql<{ count: string }>`
        with gone as (delete from ${table("sync_deletions")} where deleted_at < ${before} returning owner_id, version),
        newest as (select owner_id, max(version) as version from gone group by owner_id),
        noted as (
          update ${table("sync_counters")} as counter set pruned_version = newest.version
          from newest where counter.owner_id = newest.owner_id and counter.pruned_version < newest.version
        )
        select count(*) as count from gone`.execute(db);
      return Number(rows[0]!.count);
    },
  };
}
