import type { Kysely, Selectable } from "kysely";
import type { Visit, VisitRepository } from "../../../ports/visit-repository.ts";
import type { Tables } from "../schema.ts";
import { putFilesOnRemovalList } from "./files.ts";

export function createVisitRepository(db: Kysely<Tables>): VisitRepository {
  /** The people of a visit, their sessions and their things go with it, because of "on delete cascade". */
  async function removeVisits(ids: string[]): Promise<number> {
    if (ids.length === 0) return 0;
    const rows = await db
      .with("removals", (part) => putFilesOnRemovalList(part, (query) => query.where("users.visit_id", "in", ids)))
      .deleteFrom("visits")
      .where("id", "in", ids)
      .returning("id")
      .execute();
    return rows.length;
  }

  return {
    async create({ id, createdAt, endsAt }) {
      await db.insertInto("visits").values({ id, created_at: createdAt, ends_at: endsAt }).execute();
    },

    async find(id) {
      const row = await db.selectFrom("visits").selectAll().where("id", "=", id).executeTakeFirst();
      return row ? toVisit(row) : null;
    },

    async countOpen(now) {
      const { count, first_end } = await db
        .selectFrom("visits")
        .select(({ fn }) => [fn.countAll<string>().as("count"), fn.min<Date | null>("ends_at").as("first_end")])
        .where("ends_at", ">", now)
        .executeTakeFirstOrThrow();
      return { count: Number(count), firstEnd: first_end };
    },

    async remove(id) {
      await removeVisits([id]);
    },

    async removeEnded(now, limit) {
      const ended = await db
        .selectFrom("visits")
        .select("id")
        .where("ends_at", "<=", now)
        .orderBy("ends_at")
        .limit(limit)
        .execute();
      return removeVisits(ended.map(({ id }) => id));
    },
  };
}

const toVisit = (row: Selectable<Tables["visits"]>): Visit => ({
  id: row.id,
  createdAt: row.created_at,
  endsAt: row.ends_at,
});
