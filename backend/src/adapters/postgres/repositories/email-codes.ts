import type { Kysely, Selectable } from "kysely";
import type { EmailCode, EmailCodeRepository } from "../../../ports/email-code-repository.ts";
import type { EmailCodeTable, Tables } from "../schema.ts";

export function createEmailCodeRepository(db: Kysely<Tables>): EmailCodeRepository {
  return {
    async create(code) {
      await db
        .insertInto("email_codes")
        .values({
          id: code.id,
          purpose: code.purpose,
          email: code.email,
          name: code.name,
          code_hash: code.codeHash,
          tries: code.tries,
          expires_at: code.expiresAt,
          used_at: code.usedAt,
        })
        .execute();
    },

    async claimTry(id, purpose, { now, maxTries }) {
      // One statement, so ten answers at the same moment do not all see the first try.
      const row = await db
        .updateTable("email_codes")
        .set(({ eb }) => ({ tries: eb("tries", "+", 1) }))
        .where("id", "=", id)
        .where("purpose", "=", purpose)
        .where("used_at", "is", null)
        .where("expires_at", ">", now)
        .where("tries", "<", maxTries)
        .returningAll()
        .executeTakeFirst();
      return row ? toCode(row) : null;
    },

    async prolong(id, expiresAt) {
      await db.updateTable("email_codes").set({ expires_at: expiresAt }).where("id", "=", id).execute();
    },

    async use(id, now) {
      const { numUpdatedRows } = await db
        .updateTable("email_codes")
        .set({ used_at: now })
        .where("id", "=", id)
        .where("used_at", "is", null)
        .where("expires_at", ">", now)
        .executeTakeFirst();
      return numUpdatedRows === 1n;
    },

    async giveBack(id, expiresAt) {
      await db.updateTable("email_codes").set({ used_at: null, expires_at: expiresAt }).where("id", "=", id).execute();
    },

    async removeExpired(now) {
      const { numDeletedRows } = await db.deleteFrom("email_codes").where("expires_at", "<=", now).executeTakeFirst();
      return Number(numDeletedRows);
    },
  };
}

const toCode = (row: Selectable<EmailCodeTable>): EmailCode => ({
  id: row.id,
  purpose: row.purpose,
  email: row.email,
  name: row.name,
  codeHash: row.code_hash,
  tries: row.tries,
  expiresAt: row.expires_at,
  usedAt: row.used_at,
});
