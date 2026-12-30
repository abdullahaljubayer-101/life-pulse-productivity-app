import type { Kysely, Selectable } from "kysely";
import type { Session, SessionRepository } from "../../../ports/session-repository.ts";
import type { SessionTable, Tables } from "../schema.ts";
import { toUser } from "./users.ts";

export function createSessionRepository(db: Kysely<Tables>): SessionRepository {
  return {
    async create(session) {
      await db
        .insertInto("sessions")
        .values({
          token_hash: session.tokenHash,
          user_id: session.userId,
          client: session.client,
          created_at: session.createdAt,
          last_used_at: session.lastUsedAt,
          expires_at: session.expiresAt,
        })
        .execute();
    },

    async find(tokenHash, now) {
      const row = await db
        .selectFrom("sessions")
        .innerJoin("users", "users.id", "sessions.user_id")
        .selectAll("users")
        // Both tables have this column.
        .select(["sessions.created_at as session_created_at", "token_hash", "user_id", "client", "last_used_at", "expires_at"])
        .where("token_hash", "=", tokenHash)
        .where("expires_at", ">", now)
        .executeTakeFirst();
      return row ? { session: toSession({ ...row, created_at: row.session_created_at }), user: toUser(row) } : null;
    },

    async prolong(tokenHash, { lastUsedAt, expiresAt }) {
      await db
        .updateTable("sessions")
        .set({ last_used_at: lastUsedAt, expires_at: expiresAt })
        .where("token_hash", "=", tokenHash)
        .execute();
    },

    async remove(tokenHash) {
      await db.deleteFrom("sessions").where("token_hash", "=", tokenHash).execute();
    },

    async removeAll(userId, exceptTokenHash) {
      await db
        .deleteFrom("sessions")
        .where("user_id", "=", userId)
        .$if(exceptTokenHash !== undefined, (query) => query.where("token_hash", "!=", exceptTokenHash!))
        .execute();
    },

    async keepNewest(userId, count) {
      await db
        .deleteFrom("sessions")
        .where("token_hash", "in", (query) =>
          query
            .selectFrom("sessions")
            .select("token_hash")
            .where("user_id", "=", userId)
            .orderBy("last_used_at", "desc")
            .offset(count),
        )
        .execute();
    },

    async removeExpired(now) {
      const { numDeletedRows } = await db.deleteFrom("sessions").where("expires_at", "<=", now).executeTakeFirst();
      return Number(numDeletedRows);
    },
  };
}

const toSession = (row: Selectable<SessionTable>): Session => ({
  tokenHash: row.token_hash,
  userId: row.user_id,
  client: row.client,
  createdAt: row.created_at,
  lastUsedAt: row.last_used_at,
  expiresAt: row.expires_at,
});
