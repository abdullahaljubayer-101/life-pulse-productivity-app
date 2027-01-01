import type { Kysely } from "kysely";
import type { BlockRepository } from "../../../ports/block-repository.ts";
import type { Tables } from "../schema.ts";

export function createBlockRepository(db: Kysely<Tables>): BlockRepository {
  return {
    list: (userId) =>
      db
        .selectFrom("blocks")
        .innerJoin("users", "users.id", "blocks.blocked_id")
        .select(["users.id", "users.name"])
        .where("blocks.user_id", "=", userId)
        .orderBy("blocks.created_at", "desc")
        .orderBy("users.id")
        .execute(),
    async add(userId, blockedId, now) {
      await db.insertInto("blocks").values({ user_id: userId, blocked_id: blockedId, created_at: now }).onConflict((conflict) => conflict.doNothing()).execute();
    },
    async remove(userId, blockedId) {
      await db.deleteFrom("blocks").where("user_id", "=", userId).where("blocked_id", "=", blockedId).execute();
    },
    async hasMet(userId, otherId) {
      const ownGroups = db.selectFrom("group_members").select("group_id").where("user_id", "=", userId);
      const isMember = db.selectFrom("group_members").select("user_id").where("user_id", "=", otherId).where("group_id", "in", ownGroups);
      const hasWritten = db.selectFrom("messages").select("id").where("author_id", "=", otherId).where("group_id", "in", ownGroups);
      const row = await db.selectNoFrom((one) => one.or([one.exists(isMember), one.exists(hasWritten)]).as("has_met")).executeTakeFirstOrThrow();
      return Boolean(row.has_met);
    },

    async addReport(userId, messageId, now) {
      const added = await db
        .insertInto("reports")
        .values({ user_id: userId, message_id: messageId, created_at: now })
        .onConflict((conflict) => conflict.doNothing())
        .returning("message_id")
        .executeTakeFirst();
      return added !== undefined;
    },
    async takeBackReport(userId, messageId) {
      await db.deleteFrom("reports").where("user_id", "=", userId).where("message_id", "=", messageId).execute();
    },
  };
}
