import { sql, type Kysely, type QueryCreator, type SelectQueryBuilder, type Selectable } from "kysely";
import type { FileRepository, StoredFile } from "../../../ports/file-repository.ts";
import type { FileTable, Tables } from "../schema.ts";

type FilesOfPeople = SelectQueryBuilder<Tables, "files" | "users", object>;

export function createFileRepository(db: Kysely<Tables>): FileRepository {
  return {
    async announce(storageKey, removeAfter) {
      await db.insertInto("file_removals").values({ storage_key: storageKey, remove_after: removeAfter }).execute();
    },

    async add(file) {
      await db
        .with("kept", (part) => part.deleteFrom("file_removals").where("storage_key", "=", file.storageKey))
        .insertInto("files")
        .values({
          id: file.id,
          owner_id: file.ownerId,
          storage_key: file.storageKey,
          type: file.type,
          size: file.size,
          width: file.width,
          height: file.height,
          created_at: file.createdAt,
        })
        .execute();
    },

    async find(ownerId, id) {
      const row = await db
        .selectFrom("files")
        .selectAll()
        .where("id", "=", id)
        .where("owner_id", "=", ownerId)
        .executeTakeFirst();
      return row ? toFile(row) : null;
    },

    async release(ownerId, id, now) {
      await db
        .with("released", (part) =>
          part.deleteFrom("files").where("id", "=", id).where("owner_id", "=", ownerId).returning("storage_key"),
        )
        .insertInto("file_removals")
        .columns(["storage_key", "remove_after"])
        .expression((query) => query.selectFrom("released").select(["storage_key", sql<Date>`${now}::timestamptz`.as("remove_after")]))
        .execute();
    },

    async totalSize() {
      const { size } = await db
        .selectFrom("files")
        .select(({ fn }) => fn.sum<string | null>("size").as("size"))
        .executeTakeFirstOrThrow();
      return Number(size ?? 0);
    },

    async listToRemove(now, limit) {
      const rows = await db
        .selectFrom("file_removals")
        .select("storage_key")
        .where("remove_after", "<=", now)
        .orderBy("remove_after")
        .limit(limit)
        .execute();
      return rows.map((row) => row.storage_key);
    },

    async forgetRemoved(storageKeys) {
      if (storageKeys.length === 0) return;
      await db.deleteFrom("file_removals").where("storage_key", "in", storageKeys).execute();
    },
  };
}

/** Used in the same statement that removes the owners, because the rows of their files go with them. */
export function putFilesOnRemovalList(db: QueryCreator<Tables>, choose: (query: FilesOfPeople) => FilesOfPeople) {
  return db
    .insertInto("file_removals")
    .columns(["storage_key", "remove_after"])
    .expression((query) =>
      choose(query.selectFrom("files").innerJoin("users", "users.id", "files.owner_id")).select([
        "files.storage_key",
        sql<Date>`now()`.as("remove_after"),
      ]),
    )
    .onConflict((conflict) => conflict.column("storage_key").doNothing());
}

function toFile(row: Selectable<FileTable>): StoredFile {
  return {
    id: row.id,
    ownerId: row.owner_id,
    storageKey: row.storage_key,
    type: row.type,
    size: row.size,
    width: row.width,
    height: row.height,
    createdAt: row.created_at,
  };
}
