import { sql, type Kysely } from "kysely";

const newestFirst = ["file_removals", "files", "email_codes", "sessions", "users", "visits", "task_runs"];

export async function up(db: Kysely<unknown>): Promise<void> {
  await db.schema
    .createTable("visits")
    .addColumn("id", "uuid", (column) => column.primaryKey())
    .addColumn("created_at", "timestamptz", (column) => column.notNull())
    .addColumn("ends_at", "timestamptz", (column) => column.notNull())
    .execute();
  await db.schema.createIndex("visits_ends_at").on("visits").column("ends_at").execute();

  await db.schema
    .createTable("users")
    .addColumn("id", "uuid", (column) => column.primaryKey())
    .addColumn("kind", "varchar(10)", (column) => column.notNull().check(sql`kind in ('real', 'demo')`))
    // The login itself is in the schema of Supabase Auth, which this role may not see. So this is no foreign key.
    .addColumn("auth_subject", "varchar(100)", (column) => column.unique())
    .addColumn("visit_id", "uuid", (column) => column.references("visits.id").onDelete("cascade"))
    .addColumn("email", "varchar(254)", (column) => column.notNull())
    .addColumn("name", "varchar(60)", (column) => column.notNull())
    .addColumn("photo_file_id", "uuid")
    .addColumn("time_zone", "varchar(60)", (column) => column.notNull())
    .addColumn("currency", "varchar(3)", (column) => column.notNull())
    .addColumn("theme", "varchar(10)", (column) => column.notNull().check(sql`theme in ('system', 'light', 'dark')`))
    .addColumn("created_at", "timestamptz", (column) => column.notNull())
    // A real person has a login and no visit. A demo person has a visit and no login.
    .addCheckConstraint(
      "users_kind_fits",
      sql`(kind = 'real' and auth_subject is not null and visit_id is null) or (kind = 'demo' and auth_subject is null and visit_id is not null)`,
    )
    .execute();
  await db.schema.createIndex("users_visit_id").on("users").column("visit_id").execute();

  await db.schema
    .createTable("sessions")
    .addColumn("token_hash", "char(64)", (column) => column.primaryKey())
    .addColumn("user_id", "uuid", (column) => column.notNull().references("users.id").onDelete("cascade"))
    .addColumn("client", "varchar(10)", (column) => column.notNull().check(sql`client in ('web', 'phone')`))
    .addColumn("created_at", "timestamptz", (column) => column.notNull())
    .addColumn("last_used_at", "timestamptz", (column) => column.notNull())
    .addColumn("expires_at", "timestamptz", (column) => column.notNull())
    .execute();
  await db.schema.createIndex("sessions_user_id").on("sessions").column("user_id").execute();
  await db.schema.createIndex("sessions_expires_at").on("sessions").column("expires_at").execute();

  await db.schema
    .createTable("email_codes")
    .addColumn("id", "uuid", (column) => column.primaryKey())
    .addColumn("purpose", "varchar(10)", (column) => column.notNull().check(sql`purpose in ('sign-up', 'reset')`))
    .addColumn("email", "varchar(254)", (column) => column.notNull())
    .addColumn("name", "varchar(60)")
    .addColumn("code_hash", "char(64)", (column) => column.notNull())
    .addColumn("tries", "integer", (column) => column.notNull())
    .addColumn("expires_at", "timestamptz", (column) => column.notNull())
    .addColumn("used_at", "timestamptz")
    .execute();
  await db.schema.createIndex("email_codes_expires_at").on("email_codes").column("expires_at").execute();

  await db.schema
    .createTable("files")
    .addColumn("id", "uuid", (column) => column.primaryKey())
    .addColumn("owner_id", "uuid", (column) => column.notNull().references("users.id").onDelete("cascade"))
    .addColumn("storage_key", "varchar(200)", (column) => column.notNull().unique())
    .addColumn("type", "varchar(50)", (column) => column.notNull())
    .addColumn("size", "integer", (column) => column.notNull())
    .addColumn("width", "integer", (column) => column.notNull())
    .addColumn("height", "integer", (column) => column.notNull())
    .addColumn("created_at", "timestamptz", (column) => column.notNull())
    .execute();
  await db.schema.createIndex("files_owner_id").on("files").column("owner_id").execute();
  await db.schema
    .alterTable("users")
    .addForeignKeyConstraint("users_photo_file_id_fk", ["photo_file_id"], "files", ["id"])
    .onDelete("set null")
    .execute();

  await db.schema
    .createTable("file_removals")
    .addColumn("storage_key", "varchar(200)", (column) => column.primaryKey())
    .addColumn("remove_after", "timestamptz", (column) => column.notNull())
    .execute();

  await db.schema
    .createTable("task_runs")
    .addColumn("task", "varchar(50)", (column) => column.notNull())
    .addColumn("run_key", "varchar(50)", (column) => column.notNull())
    .addColumn("started_at", "timestamptz", (column) => column.notNull())
    .addColumn("finished_at", "timestamptz")
    .addPrimaryKeyConstraint("task_runs_pk", ["task", "run_key"])
    .execute();
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await db.schema.alterTable("users").dropConstraint("users_photo_file_id_fk").execute();
  for (const table of newestFirst) await db.schema.dropTable(table).execute();
}
