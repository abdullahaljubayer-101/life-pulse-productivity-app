import { sql, type Kysely } from "kysely";
import { schemaName } from "../schema.ts";

// A project belongs to a person or to a group, and so do its to-dos. Everything that was written for the things of a
// person then works for a group too: the limits, the counter of changes and the marks of what is gone. For that, people
// and groups share one table with their ids, and `owner_id` points to it.

const name = (text: string) => sql.id(schemaName, text);
const withOwner = ["categories", "projects", "todos", "habits", "money_entries", "budgets", "sync_counters", "sync_deletions"] as const;
/** The tables whose rows can go from a person to a group and back. */
const shareable = ["projects", "todos"] as const;

export async function up(db: Kysely<unknown>): Promise<void> {
  await db.schema.createTable("owners").addColumn("id", "uuid", (column) => column.primaryKey()).execute();
  await sql`insert into ${name("owners")} (id) select id from ${name("users")}`.execute(db);
  await ownersComeAndGoWith(db, "users");

  for (const table of withOwner) await pointOwnerTo(db, table, "owners");

  await db.schema
    .createTable("groups")
    .addColumn("id", "uuid", (column) => column.primaryKey().references("owners.id").onDelete("cascade"))
    .addColumn("name", "varchar(60)", (column) => column.notNull())
    // A group of a demo visit goes with it.
    .addColumn("visit_id", "uuid", (column) => column.references("visits.id").onDelete("cascade"))
    .addColumn("is_sample", "boolean", (column) => column.notNull())
    // The last part of the name of its live channel. It changes when somebody leaves.
    .addColumn("channel_key", "varchar(50)", (column) => column.notNull())
    .addColumn("created_at", "timestamptz", (column) => column.notNull())
    .execute();
  await db.schema.createIndex("groups_visit_id").on("groups").column("visit_id").execute();
  await ownersComeAndGoWith(db, "groups");

  await db.schema
    .createTable("group_members")
    .addColumn("group_id", "uuid", (column) => column.notNull().references("groups.id").onDelete("cascade"))
    .addColumn("user_id", "uuid", (column) => column.notNull().references("users.id").onDelete("cascade"))
    .addColumn("role", "varchar(10)", (column) => column.notNull().check(sql`role in ('owner', 'member')`))
    .addColumn("joined_at", "timestamptz", (column) => column.notNull())
    .addPrimaryKeyConstraint("group_members_pkey", ["group_id", "user_id"])
    .execute();
  await db.schema.createIndex("group_members_user_id").on("group_members").column("user_id").execute();
  await db.schema.createIndex("group_members_one_owner").unique().on("group_members").column("group_id").where(sql.ref("role"), "=", "owner").execute();

  // Somebody who was removed cannot come back with a link, until the owner allows it.
  await db.schema
    .createTable("group_removals")
    .addColumn("group_id", "uuid", (column) => column.notNull().references("groups.id").onDelete("cascade"))
    .addColumn("user_id", "uuid", (column) => column.notNull().references("users.id").onDelete("cascade"))
    .addColumn("removed_at", "timestamptz", (column) => column.notNull())
    .addPrimaryKeyConstraint("group_removals_pkey", ["group_id", "user_id"])
    .execute();
  await db.schema.createIndex("group_removals_user_id").on("group_removals").column("user_id").execute();

  // One link for each group.
  await db.schema
    .createTable("group_invites")
    .addColumn("group_id", "uuid", (column) => column.primaryKey().references("groups.id").onDelete("cascade"))
    .addColumn("code", "varchar(20)", (column) => column.notNull().unique())
    .addColumn("expires_at", "timestamptz", (column) => column.notNull())
    .execute();

  await sql`
    alter table ${name("users")}
      drop constraint users_kind_check,
      drop constraint users_kind_fits,
      add constraint users_kind_check check (kind in ('real', 'demo', 'guest', 'sample')),
      -- A guest belongs to a demo visit. The sample people belong to nobody and cannot log in.
      add constraint users_kind_fits check (
        (kind = 'real' and auth_subject is not null and visit_id is null)
        or (kind in ('demo', 'guest') and auth_subject is null and visit_id is not null)
        or (kind = 'sample' and auth_subject is null and visit_id is null)
      )`.execute(db);

  // Who has brought the project into the group. It goes back to this person.
  await db.schema.alterTable("projects").addColumn("shared_by", "uuid", (column) => column.references("users.id").onDelete("set null")).execute();
  await db.schema.createIndex("projects_shared_by").on("projects").column("shared_by").execute();
  for (const column of ["added_by", "assignee_id", "completed_by"]) {
    await db.schema.alterTable("todos").addColumn(column, "uuid", (added) => added.references("users.id").onDelete("set null")).execute();
    await db.schema.createIndex(`todos_${column}`).on("todos").column(column).execute();
  }

  // For the phones of the owner before, it is gone.
  await sql`
    create function ${name("move_to_owner")}() returns trigger language plpgsql set search_path = '' as $$
    begin
      insert into ${name("sync_deletions")} as mark (owner_id, kind, row_key, version, deleted_at)
      select id, tg_argv[0], old.id::text, ${name("next_version")}(id), now() from ${name("owners")} where id = old.owner_id
      on conflict (owner_id, kind, row_key) do update set version = excluded.version, deleted_at = excluded.deleted_at;
      delete from ${name("sync_deletions")} where owner_id = new.owner_id and kind = tg_argv[0] and row_key = new.id::text;
      return null;
    end $$`.execute(db);
  for (const table of shareable) {
    await sql`
      create trigger move_to_owner after update of owner_id on ${name(table)}
      for each row when (old.owner_id <> new.owner_id) execute function ${name("move_to_owner")}(${sql.lit(table)})`.execute(db);
  }

  // Whatever removes the row of a file, also the end of a group or an account: the file itself goes too.
  await sql`
    create function ${name("remove_file")}() returns trigger language plpgsql set search_path = '' as $$
    begin
      insert into ${name("file_removals")} (storage_key, remove_after) values (old.storage_key, now()) on conflict (storage_key) do nothing;
      return null;
    end $$`.execute(db);
  await sql`create trigger remove_file after delete on ${name("files")} for each row execute function ${name("remove_file")}()`.execute(db);
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await sql`drop trigger remove_file on ${name("files")}`.execute(db);
  await sql`drop function ${name("remove_file")}()`.execute(db);
  for (const table of shareable) await sql`drop trigger move_to_owner on ${name(table)}`.execute(db);
  await sql`drop function ${name("move_to_owner")}()`.execute(db);
  for (const column of ["added_by", "assignee_id", "completed_by"]) await db.schema.alterTable("todos").dropColumn(column).execute();
  await db.schema.alterTable("projects").dropColumn("shared_by").execute();
  await sql`delete from ${name("users")} where kind in ('guest', 'sample')`.execute(db);
  await sql`
    alter table ${name("users")}
      drop constraint users_kind_check,
      drop constraint users_kind_fits,
      add constraint users_kind_check check (kind in ('real', 'demo')),
      add constraint users_kind_fits check (
        (kind = 'real' and auth_subject is not null and visit_id is null)
        or (kind = 'demo' and auth_subject is null and visit_id is not null)
      )`.execute(db);
  await sql`delete from ${name("groups")}`.execute(db);
  for (const table of ["group_invites", "group_removals", "group_members", "groups"]) await db.schema.dropTable(table).execute();
  for (const table of withOwner) await pointOwnerTo(db, table, "users");
  await sql`drop trigger add_owner on ${name("users")}`.execute(db);
  await sql`drop trigger remove_owner on ${name("users")}`.execute(db);
  await db.schema.alterTable("users").dropConstraint("users_id_fkey").execute();
  await sql`drop function ${name("add_owner")}()`.execute(db);
  await sql`drop function ${name("remove_owner")}()`.execute(db);
  await db.schema.dropTable("owners").execute();
}

/** The database does this by itself, because the older version of the API that is still live knows nothing of owners. */
async function ownersComeAndGoWith(db: Kysely<unknown>, table: "users" | "groups"): Promise<void> {
  if (table === "users") {
    await sql`
      create function ${name("add_owner")}() returns trigger language plpgsql set search_path = '' as $$
      begin
        insert into ${name("owners")} (id) values (new.id) on conflict (id) do nothing;
        return new;
      end $$`.execute(db);
    await sql`
      create function ${name("remove_owner")}() returns trigger language plpgsql set search_path = '' as $$
      begin
        delete from ${name("owners")} where id = old.id;
        return null;
      end $$`.execute(db);
    await sql`
      alter table ${name("users")}
        add constraint users_id_fkey foreign key (id) references ${name("owners")} (id) on delete cascade`.execute(db);
  }
  await sql`create trigger add_owner before insert on ${name(table)} for each row execute function ${name("add_owner")}()`.execute(db);
  await sql`create trigger remove_owner after delete on ${name(table)} for each row execute function ${name("remove_owner")}()`.execute(db);
}

/** Everything of an owner goes with the owner, as before. */
async function pointOwnerTo(db: Kysely<unknown>, table: (typeof withOwner)[number], owners: "owners" | "users"): Promise<void> {
  const constraint = sql.id(`${table}_owner_id_fkey`);
  await sql`
    alter table ${name(table)}
      drop constraint ${constraint},
      add constraint ${constraint} foreign key (owner_id) references ${name(owners)} (id) on delete cascade`.execute(db);
  if (table === "sync_deletions") await functionsLookInto(db, owners);
}

/** The functions of the migration "0005-sync", with the other table. */
async function functionsLookInto(db: Kysely<unknown>, owners: "owners" | "users"): Promise<void> {
  await sql`
    create or replace function ${name("next_version")}(person uuid) returns bigint language plpgsql set search_path = '' as $$
    declare
      result bigint;
    begin
      insert into ${name("sync_counters")} as counter (owner_id, version, changed_in)
      select id, 1, pg_current_xact_id() from ${name(owners)} where id = person
      on conflict (owner_id) do update set
        version = counter.version + (case when counter.changed_in = pg_current_xact_id() then 0 else 1 end),
        changed_in = pg_current_xact_id()
      returning version into result;
      return coalesce(result, 0);
    end $$`.execute(db);
  await sql`
    create or replace function ${name("mark_deleted")}() returns trigger language plpgsql set search_path = '' as $$
    begin
      insert into ${name("sync_deletions")} as mark (owner_id, kind, row_key, version, deleted_at)
      select id, tg_argv[0], ${name("sync_key")}(tg_argv[0], to_jsonb(old)), ${name("next_version")}(id), now()
      from ${name(owners)} where id = old.owner_id
      on conflict (owner_id, kind, row_key) do update set version = excluded.version, deleted_at = excluded.deleted_at;
      return null;
    end $$`.execute(db);
}
