import { sql, type Kysely } from "kysely";
import { schemaName } from "../schema.ts";

const newestFirst = ["todo_steps", "todos", "projects", "categories"];

export async function up(db: Kysely<unknown>): Promise<void> {
  await db.schema
    .createTable("categories")
    .addColumn("id", "uuid", (column) => column.primaryKey())
    .addColumn("owner_id", "uuid", (column) => column.notNull().references("users.id").onDelete("cascade"))
    .addColumn("name", "varchar(40)", (column) => column.notNull())
    .addColumn("created_at", "timestamptz", (column) => column.notNull())
    .execute();
  await db.schema
    .createIndex("categories_owner_id_name")
    .unique()
    .on("categories")
    .columns(["owner_id", sql`lower(name)`])
    .execute();

  await db.schema
    .createTable("projects")
    .addColumn("id", "uuid", (column) => column.primaryKey())
    .addColumn("owner_id", "uuid", (column) => column.notNull().references("users.id").onDelete("cascade"))
    .addColumn("name", "varchar(100)", (column) => column.notNull())
    .addColumn("deadline", "date")
    .addColumn("finished_at", "timestamptz")
    .addColumn("created_at", "timestamptz", (column) => column.notNull())
    .addColumn("is_sample", "boolean", (column) => column.notNull())
    .addColumn("changed_at", "timestamptz")
    .execute();
  await db.schema.createIndex("projects_owner_id").on("projects").column("owner_id").execute();

  await db.schema
    .createTable("todos")
    .addColumn("id", "uuid", (column) => column.primaryKey())
    .addColumn("owner_id", "uuid", (column) => column.notNull().references("users.id").onDelete("cascade"))
    .addColumn("project_id", "uuid", (column) => column.references("projects.id").onDelete("set null"))
    .addColumn("category_id", "uuid", (column) => column.references("categories.id").onDelete("set null"))
    .addColumn("title", "varchar(200)", (column) => column.notNull())
    .addColumn("notes", "varchar(1000)", (column) => column.notNull())
    // A day and a time without a time zone: Friday is Friday, wherever the person is.
    .addColumn("due_day", "date")
    .addColumn("due_time", "time")
    .addColumn("priority", "varchar(10)", (column) => column.notNull().check(sql`priority in ('high', 'normal', 'low')`))
    .addColumn("repeat_rule", "jsonb")
    .addColumn("reminder_minutes", "integer")
    .addColumn("completed_at", "timestamptz")
    .addColumn("created_at", "timestamptz", (column) => column.notNull())
    .addColumn("is_sample", "boolean", (column) => column.notNull())
    .addColumn("changed_at", "timestamptz")
    // Unique, so a to-do that is ticked off twice at the same moment comes again only once.
    .addColumn("follows_id", "uuid", (column) => column.unique().references("todos.id").onDelete("set null"))
    .addCheckConstraint(
      "todos_day_for_the_rest",
      sql`due_day is not null or (due_time is null and repeat_rule is null and reminder_minutes is null)`,
    )
    .execute();
  await db.schema.createIndex("todos_owner_id_due_day").on("todos").columns(["owner_id", "due_day"]).execute();
  await db.schema.createIndex("todos_project_id").on("todos").column("project_id").execute();
  await db.schema.createIndex("todos_category_id").on("todos").column("category_id").execute();

  await db.schema
    .createTable("todo_steps")
    .addColumn("id", "uuid", (column) => column.primaryKey())
    .addColumn("todo_id", "uuid", (column) => column.notNull().references("todos.id").onDelete("cascade"))
    .addColumn("position", "integer", (column) => column.notNull())
    .addColumn("title", "varchar(100)", (column) => column.notNull())
    .addColumn("is_done", "boolean", (column) => column.notNull())
    .execute();
  await db.schema.createIndex("todo_steps_todo_id").on("todo_steps").column("todo_id").execute();

  // New people get these when they arrive. The ones who are here already get them now.
  for (const name of ["Home", "Work", "Health", "Study"]) {
    await sql`
      insert into ${sql.id(schemaName, "categories")} (id, owner_id, name, created_at)
      select gen_random_uuid(), id, ${name}, now() from ${sql.id(schemaName, "users")}`.execute(db);
  }
}

export async function down(db: Kysely<unknown>): Promise<void> {
  for (const table of newestFirst) await db.schema.dropTable(table).execute();
}
