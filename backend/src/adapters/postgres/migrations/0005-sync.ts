import { sql, type Kysely } from "kysely";
import { schemaName } from "../schema.ts";

// For the phone app without internet: it asks for everything that is new since its last time. So each thing of a person
// has a version, and whatever is gone leaves a mark. The database does this by itself. Then no change is ever missed, also
// not one of an older version of the API that is still live, or a project that leaves its to-dos without one.

const name = (text: string) => sql.id(schemaName, text);
/** The tables with the things of a person. The second word is what the apps call them. */
const owned = [
  ["categories", "categories"],
  ["projects", "projects"],
  ["todos", "todos"],
  ["habits", "habits"],
  ["money_entries", "entries"],
  ["budgets", "budgets"],
] as const;
const withVersion = [...owned.map(([table]) => table), "habit_days"];
const withParts = ["categories", "projects", "todos", "habits", "money_entries"];

export async function up(db: Kysely<unknown>): Promise<void> {
  await db.schema
    .createTable("sync_counters")
    .addColumn("owner_id", "uuid", (column) => column.primaryKey().references("users.id").onDelete("cascade"))
    .addColumn("version", "bigint", (column) => column.notNull())
    // The transaction that has raised it last.
    .addColumn("changed_in", sql`xid8`, (column) => column.notNull())
    // Marks up to this version can be gone. A phone that knows less than this starts from the beginning.
    .addColumn("pruned_version", "bigint", (column) => column.notNull().defaultTo(0))
    .execute();
  await db.schema
    .createTable("sync_deletions")
    .addColumn("owner_id", "uuid", (column) => column.notNull().references("users.id").onDelete("cascade"))
    .addColumn("kind", "varchar(20)", (column) => column.notNull())
    .addColumn("row_key", "varchar(50)", (column) => column.notNull())
    .addColumn("version", "bigint", (column) => column.notNull())
    .addColumn("deleted_at", "timestamptz", (column) => column.notNull())
    .addPrimaryKeyConstraint("sync_deletions_pkey", ["owner_id", "kind", "row_key"])
    .execute();
  await db.schema.createIndex("sync_deletions_deleted_at").on("sync_deletions").column("deleted_at").execute();
  // The changes that have come from a phone, so none of them counts twice.
  await db.schema
    .createTable("sync_changes")
    .addColumn("user_id", "uuid", (column) => column.notNull().references("users.id").onDelete("cascade"))
    .addColumn("change_id", "uuid", (column) => column.notNull())
    .addColumn("applied_at", "timestamptz", (column) => column.notNull())
    .addPrimaryKeyConstraint("sync_changes_pkey", ["user_id", "change_id"])
    .execute();
  await db.schema.createIndex("sync_changes_applied_at").on("sync_changes").column("applied_at").execute();

  for (const table of withVersion) {
    await db.schema.alterTable(table).addColumn("version", "bigint", (column) => column.notNull().defaultTo(0)).execute();
  }
  for (const table of withParts) {
    await db.schema.alterTable(table).addColumn("field_times", "jsonb", (column) => column.notNull().defaultTo(sql`'{}'::jsonb`)).execute();
  }
  await db.schema.alterTable("budgets").addColumn("changed_at", "timestamptz").execute();
  await db.schema.alterTable("habit_days").addColumn("ticked_at", "timestamptz").execute();

  // Everything of one transaction gets the same number. Other transactions of this person wait for its end, so a smaller
  // number can never appear after a bigger one. Nothing happens for somebody whose account is being deleted.
  await sql`
    create function ${name("next_version")}(person uuid) returns bigint language plpgsql set search_path = '' as $$
    declare
      result bigint;
    begin
      insert into ${name("sync_counters")} as counter (owner_id, version, changed_in)
      select id, 1, pg_current_xact_id() from ${name("users")} where id = person
      on conflict (owner_id) do update set
        version = counter.version + (case when counter.changed_in = pg_current_xact_id() then 0 else 1 end),
        changed_in = pg_current_xact_id()
      returning version into result;
      return coalesce(result, 0);
    end $$`.execute(db);

  await sql`
    create function ${name("set_version")}() returns trigger language plpgsql set search_path = '' as $$
    begin
      new.version := ${name("next_version")}(new.owner_id);
      return new;
    end $$`.execute(db);
  await sql`
    create function ${name("set_version_of_day")}() returns trigger language plpgsql set search_path = '' as $$
    begin
      new.version := ${name("next_version")}((select owner_id from ${name("habits")} where id = new.habit_id));
      return new;
    end $$`.execute(db);

  await sql`
    create function ${name("sync_key")}(kind text, thing jsonb) returns text language sql immutable set search_path = '' as $$
      select case when kind = 'budgets' then (thing->>'currency') || ' ' || left(thing->>'month', 7) else thing->>'id' end
    $$`.execute(db);
  await sql`
    create function ${name("mark_deleted")}() returns trigger language plpgsql set search_path = '' as $$
    begin
      insert into ${name("sync_deletions")} as mark (owner_id, kind, row_key, version, deleted_at)
      select id, tg_argv[0], ${name("sync_key")}(tg_argv[0], to_jsonb(old)), ${name("next_version")}(id), now()
      from ${name("users")} where id = old.owner_id
      on conflict (owner_id, kind, row_key) do update set version = excluded.version, deleted_at = excluded.deleted_at;
      return null;
    end $$`.execute(db);
  await sql`
    create function ${name("unmark_deleted")}() returns trigger language plpgsql set search_path = '' as $$
    begin
      delete from ${name("sync_deletions")}
      where owner_id = new.owner_id and kind = tg_argv[0] and row_key = ${name("sync_key")}(tg_argv[0], to_jsonb(new));
      return null;
    end $$`.execute(db);

  for (const [table, kind] of owned) {
    await sql`
      create trigger set_version before insert or update on ${name(table)}
      for each row execute function ${name("set_version")}()`.execute(db);
    await sql`
      create trigger mark_deleted after delete on ${name(table)}
      for each row execute function ${name("mark_deleted")}(${sql.lit(kind)})`.execute(db);
    await sql`
      create trigger unmark_deleted after insert on ${name(table)}
      for each row execute function ${name("unmark_deleted")}(${sql.lit(kind)})`.execute(db);
  }
  // The days go with their habit, so they need no mark of their own.
  await sql`
    create trigger set_version before insert or update on ${name("habit_days")}
    for each row execute function ${name("set_version_of_day")}()`.execute(db);
}

export async function down(db: Kysely<unknown>): Promise<void> {
  for (const [table] of owned) {
    for (const trigger of ["set_version", "mark_deleted", "unmark_deleted"]) await sql`drop trigger ${sql.id(trigger)} on ${name(table)}`.execute(db);
  }
  await sql`drop trigger set_version on ${name("habit_days")}`.execute(db);
  for (const made of ["unmark_deleted()", "mark_deleted()", "sync_key(text, jsonb)", "set_version_of_day()", "set_version()", "next_version(uuid)"]) {
    await sql`drop function ${sql.id(schemaName)}.${sql.raw(made)}`.execute(db);
  }
  await db.schema.alterTable("habit_days").dropColumn("ticked_at").execute();
  await db.schema.alterTable("budgets").dropColumn("changed_at").execute();
  for (const table of withParts) await db.schema.alterTable(table).dropColumn("field_times").execute();
  for (const table of withVersion) await db.schema.alterTable(table).dropColumn("version").execute();
  for (const table of ["sync_changes", "sync_deletions", "sync_counters"]) await db.schema.dropTable(table).execute();
}
