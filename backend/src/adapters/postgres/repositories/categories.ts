import { sql, type Kysely, type Selectable } from "kysely";
import type { CategoryRepository, StoredCategory } from "../../../ports/category-repository.ts";
import type { CategoryTable, Tables } from "../schema.ts";
import { idOf, isChanged, plainText } from "./sync.ts";

export function createCategoryRepository(db: Kysely<Tables>): CategoryRepository {
  return {
    async add(categories) {
      if (categories.length === 0) return;
      await db
        .insertInto("categories")
        .values(categories.map(({ id, ownerId, kind, name, createdAt, fieldTimes }) => ({
            id,
            owner_id: ownerId,
            kind,
            name,
            created_at: createdAt,
            field_times: JSON.stringify(fieldTimes),
          })))
        .onConflict((conflict) => conflict.doNothing())
        .execute();
    },

    async list(ownerId) {
      const rows = await db.selectFrom("categories").selectAll().where("owner_id", "=", ownerId).execute();
      return rows.map(toCategory);
    },

    async listChanged(ownerId, changed) {
      const key = idOf("categories");
      const rows = await db.selectFrom("categories").selectAll().where("owner_id", "=", ownerId).where(isChanged("categories", key, changed)).orderBy(plainText(key)).limit(changed.limit).execute();
      return rows.map(toCategory);
    },

    async find(ownerId, id) {
      const row = await db
        .selectFrom("categories")
        .selectAll()
        .where("id", "=", id)
        .where("owner_id", "=", ownerId)
        .executeTakeFirst();
      return row ? toCategory(row) : null;
    },

    async rename(ownerId, id, name, fieldTimes) {
      const taken = await db
        .selectFrom("categories")
        .select("id")
        .where("owner_id", "=", ownerId)
        .where("kind", "=", (own) => own.selectFrom("categories as own").select("own.kind").where("own.id", "=", id).where("own.owner_id", "=", ownerId))
        .where("id", "!=", id)
        .where(sql`lower(name)`, "=", sql`lower(${name})`)
        .executeTakeFirst();
      if (taken) return false;
      await db.updateTable("categories").set({ name, field_times: JSON.stringify(fieldTimes) }).where("id", "=", id).where("owner_id", "=", ownerId).execute();
      return true;
    },

    async remove(ownerId, id) {
      const { numDeletedRows } = await db
        .deleteFrom("categories")
        .where("id", "=", id)
        .where("owner_id", "=", ownerId)
        .executeTakeFirst();
      return numDeletedRows > 0n;
    },
  };
}

const toCategory = (row: Selectable<CategoryTable>): StoredCategory => ({
  id: row.id,
  ownerId: row.owner_id,
  kind: row.kind,
  name: row.name,
  createdAt: row.created_at,
  fieldTimes: row.field_times,
});
