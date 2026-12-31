import type { Insertable, Kysely, Selectable } from "kysely";
import type { User, UserChange, UserRepository } from "../../../ports/user-repository.ts";
import type { Tables, UserTable } from "../schema.ts";
import { putFilesOnRemovalList } from "./files.ts";

export function createUserRepository(db: Kysely<Tables>): UserRepository {
  const find = async (id: string): Promise<User | null> => {
    const row = await db.selectFrom("users").selectAll().where("id", "=", id).executeTakeFirst();
    return row ? toUser(row) : null;
  };

  return {
    find,

    async findToChange(id) {
      const row = await db.selectFrom("users").selectAll().where("id", "=", id).forUpdate().executeTakeFirst();
      return row ? toUser(row) : null;
    },

    async create(user) {
      const row = await db
        .insertInto("users")
        .values(toRow(user))
        .onConflict((conflict) => conflict.column("auth_subject").doNothing())
        .returning("id")
        .executeTakeFirst();
      return row !== undefined;
    },

    async findBySubject(authSubject) {
      const row = await db.selectFrom("users").selectAll().where("auth_subject", "=", authSubject).executeTakeFirst();
      return row ? toUser(row) : null;
    },

    async update(id, change) {
      const values = toChangedColumns(change);
      if (Object.keys(values).length === 0) return find(id);
      const row = await db.updateTable("users").set(values).where("id", "=", id).returningAll().executeTakeFirst();
      return row ? toUser(row) : null;
    },

    async remove(id) {
      // One statement, so no file is forgotten when something fails in between.
      await db
        .with("removals", (part) => putFilesOnRemovalList(part, (query) => query.where("files.owner_id", "=", id)))
        .deleteFrom("users")
        .where("id", "=", id)
        .execute();
    },
  };
}

export function toUser(row: Selectable<UserTable>): User {
  return {
    id: row.id,
    kind: row.kind,
    authSubject: row.auth_subject,
    visitId: row.visit_id,
    email: row.email,
    name: row.name,
    photoFileId: row.photo_file_id,
    timeZone: row.time_zone,
    currency: row.currency,
    theme: row.theme,
    createdAt: row.created_at,
  };
}

function toRow(user: User): Insertable<UserTable> {
  return {
    id: user.id,
    kind: user.kind,
    auth_subject: user.authSubject,
    visit_id: user.visitId,
    email: user.email,
    name: user.name,
    photo_file_id: user.photoFileId,
    time_zone: user.timeZone,
    currency: user.currency,
    theme: user.theme,
    created_at: user.createdAt,
  };
}

function toChangedColumns({ email, name, photoFileId, timeZone, currency, theme }: UserChange): Partial<Insertable<UserTable>> {
  return {
    ...(email !== undefined && { email }),
    ...(name !== undefined && { name }),
    ...(photoFileId !== undefined && { photo_file_id: photoFileId }),
    ...(timeZone !== undefined && { time_zone: timeZone }),
    ...(currency !== undefined && { currency }),
    ...(theme !== undefined && { theme }),
  };
}
