import { sql, type Kysely } from "kysely";
import { schemaName } from "../schema.ts";

const name = (text: string) => sql.id(schemaName, text);

export async function up(db: Kysely<unknown>): Promise<void> {
  // Counted in the group, and every change of a chat waits for its group. So the numbers have no gap.
  for (const column of ["message_number", "message_change"]) {
    await db.schema.alterTable("groups").addColumn(column, "integer", (added) => added.notNull().defaultTo(0)).execute();
  }
  await db.schema.alterTable("group_members").addColumn("read_number", "integer", (added) => added.notNull().defaultTo(0)).execute();
  await db.schema.alterTable("group_members").addColumn("last_seen_at", "timestamptz").execute();

  await db.schema
    .createTable("messages")
    .addColumn("id", "uuid", (column) => column.primaryKey())
    .addColumn("group_id", "uuid", (column) => column.notNull().references("groups.id").onDelete("cascade"))
    .addColumn("number", "integer", (column) => column.notNull())
    .addColumn("change", "integer", (column) => column.notNull())
    .addColumn("author_id", "uuid", (column) => column.references("users.id").onDelete("set null"))
    .addColumn("kind", "varchar(10)", (column) => column.notNull().check(sql`kind in ('text', 'todo', 'notice')`))
    .addColumn("text", "varchar(1000)", (column) => column.notNull())
    .addColumn("file_id", "uuid", (column) => column.references("files.id").onDelete("set null"))
    .addColumn("todo_id", "uuid", (column) => column.references("todos.id").onDelete("set null"))
    .addColumn("reply_to_id", "uuid", (column) => column.references("messages.id").onDelete("set null"))
    .addColumn("notice", "varchar(10)")
    .addColumn("person_id", "uuid", (column) => column.references("users.id").onDelete("set null"))
    .addColumn("created_at", "timestamptz", (column) => column.notNull())
    .addColumn("edited_at", "timestamptz")
    .addColumn("deleted_at", "timestamptz")
    .addUniqueConstraint("messages_group_id_number", ["group_id", "number"])
    .addCheckConstraint("messages_notice_fits", sql`(kind = 'notice') = (notice is not null)`)
    .execute();
  await db.schema.createIndex("messages_group_id_change").on("messages").columns(["group_id", "change"]).execute();
  for (const column of ["author_id", "file_id", "todo_id", "reply_to_id", "person_id"]) {
    await db.schema.createIndex(`messages_${column}`).on("messages").column(column).where(sql.ref(column), "is not", null).execute();
  }

  await db.schema
    .createTable("reactions")
    .addColumn("message_id", "uuid", (column) => column.notNull().references("messages.id").onDelete("cascade"))
    .addColumn("user_id", "uuid", (column) => column.notNull().references("users.id").onDelete("cascade"))
    .addColumn("emoji", "varchar(10)", (column) => column.notNull())
    .addColumn("created_at", "timestamptz", (column) => column.notNull().defaultTo(sql`now()`))
    .addPrimaryKeyConstraint("reactions_pkey", ["message_id", "user_id", "emoji"])
    .execute();
  await db.schema.createIndex("reactions_user_id").on("reactions").column("user_id").execute();

  await db.schema
    .createTable("blocks")
    .addColumn("user_id", "uuid", (column) => column.notNull().references("users.id").onDelete("cascade"))
    .addColumn("blocked_id", "uuid", (column) => column.notNull().references("users.id").onDelete("cascade"))
    .addColumn("created_at", "timestamptz", (column) => column.notNull())
    .addPrimaryKeyConstraint("blocks_pkey", ["user_id", "blocked_id"])
    .execute();
  await db.schema.createIndex("blocks_blocked_id").on("blocks").column("blocked_id").execute();

  // Only who has reported what, so the same report never sends a second email. What was written stands in the email.
  await db.schema
    .createTable("reports")
    .addColumn("user_id", "uuid", (column) => column.notNull().references("users.id").onDelete("cascade"))
    .addColumn("message_id", "uuid", (column) => column.notNull().references("messages.id").onDelete("cascade"))
    .addColumn("created_at", "timestamptz", (column) => column.notNull())
    .addPrimaryKeyConstraint("reports_pkey", ["user_id", "message_id"])
    .execute();
  await db.schema.createIndex("reports_message_id").on("reports").column("message_id").execute();
  // Nobody can log in with a locked account. Only the command in docs/HANDOVER.md sets this.
  await db.schema.alterTable("users").addColumn("locked_at", "timestamptz").execute();

  // A photo in a chat belongs to the group, so it goes with it.
  await pointFilesTo(db, "owners");
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await db.schema.alterTable("users").dropColumn("locked_at").execute();
  for (const table of ["reports", "blocks", "reactions", "messages"]) await db.schema.dropTable(table).execute();
  for (const column of ["read_number", "last_seen_at"]) await db.schema.alterTable("group_members").dropColumn(column).execute();
  for (const column of ["message_number", "message_change"]) await db.schema.alterTable("groups").dropColumn(column).execute();
  await sql`delete from ${name("files")} where owner_id not in (select id from ${name("users")})`.execute(db);
  await pointFilesTo(db, "users");
}

async function pointFilesTo(db: Kysely<unknown>, owners: "owners" | "users"): Promise<void> {
  await sql`
    alter table ${name("files")}
      drop constraint files_owner_id_fkey,
      add constraint files_owner_id_fkey foreign key (owner_id) references ${name(owners)} (id) on delete cascade`.execute(db);
}
