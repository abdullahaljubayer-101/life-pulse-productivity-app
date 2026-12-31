import { sql, type Kysely } from "kysely";
import { schemaName } from "../schema.ts";

const newestFirst = ["budgets", "money_entries", "habit_days", "habits"];

const firstMoneyCategories = {
  spending: ["Food", "Rent", "Transport", "Fun", "Phone and internet"],
  income: ["Salary"],
};

export async function up(db: Kysely<unknown>): Promise<void> {
  // The version of the API that is live before this one does not know the column. It goes on with the default.
  await db.schema
    .alterTable("categories")
    .addColumn("kind", "varchar(10)", (column) => column.notNull().defaultTo("todo").check(sql`kind in ('todo', 'spending', 'income')`))
    .execute();
  await db.schema.dropIndex("categories_owner_id_name").execute();
  await db.schema
    .createIndex("categories_owner_id_kind_name")
    .unique()
    .on("categories")
    .columns(["owner_id", "kind"])
    .expression(sql`lower(name)`)
    .execute();

  await db.schema
    .createTable("habits")
    .addColumn("id", "uuid", (column) => column.primaryKey())
    .addColumn("owner_id", "uuid", (column) => column.notNull().references("users.id").onDelete("cascade"))
    .addColumn("name", "varchar(60)", (column) => column.notNull())
    .addColumn("goal", "integer", (column) => column.notNull().check(sql`goal > 0`))
    .addColumn("unit", "varchar(20)", (column) => column.notNull())
    .addColumn("reminder_time", "time")
    .addColumn("round", "integer", (column) => column.notNull())
    .addColumn("stopped_at", "timestamptz")
    .addColumn("created_at", "timestamptz", (column) => column.notNull())
    .addColumn("is_sample", "boolean", (column) => column.notNull())
    .addColumn("changed_at", "timestamptz")
    .execute();
  await db.schema.createIndex("habits_owner_id").on("habits").column("owner_id").execute();

  await db.schema
    .createTable("habit_days")
    .addColumn("habit_id", "uuid", (column) => column.notNull().references("habits.id").onDelete("cascade"))
    .addColumn("day", "date", (column) => column.notNull())
    .addColumn("count", "integer", (column) => column.notNull().check(sql`count >= 0`))
    .addColumn("goal", "integer", (column) => column.notNull().check(sql`goal > 0`))
    .addColumn("round", "integer", (column) => column.notNull())
    .addColumn("tap_ids", sql`uuid[]`, (column) => column.notNull())
    .addPrimaryKeyConstraint("habit_days_pkey", ["habit_id", "day"])
    .execute();

  await db.schema
    .createTable("money_entries")
    .addColumn("id", "uuid", (column) => column.primaryKey())
    .addColumn("owner_id", "uuid", (column) => column.notNull().references("users.id").onDelete("cascade"))
    .addColumn("kind", "varchar(10)", (column) => column.notNull().check(sql`kind in ('spending', 'income')`))
    // In the smallest unit, like poisha. A whole number is never rounded.
    .addColumn("amount", "bigint", (column) => column.notNull().check(sql`amount > 0`))
    .addColumn("currency", "varchar(3)", (column) => column.notNull())
    .addColumn("category_id", "uuid", (column) => column.references("categories.id").onDelete("set null"))
    .addColumn("note", "varchar(100)", (column) => column.notNull())
    .addColumn("day", "date", (column) => column.notNull())
    .addColumn("time", "time")
    .addColumn("created_at", "timestamptz", (column) => column.notNull())
    .addColumn("is_sample", "boolean", (column) => column.notNull())
    .addColumn("changed_at", "timestamptz")
    .execute();
  await db.schema.createIndex("money_entries_owner_id_currency_day").on("money_entries").columns(["owner_id", "currency", "day"]).execute();
  await db.schema.createIndex("money_entries_category_id").on("money_entries").column("category_id").execute();

  await db.schema
    .createTable("budgets")
    .addColumn("owner_id", "uuid", (column) => column.notNull().references("users.id").onDelete("cascade"))
    .addColumn("currency", "varchar(3)", (column) => column.notNull())
    // The first day of the first month in which it counts.
    .addColumn("month", "date", (column) => column.notNull().check(sql`extract(day from month) = 1`))
    // Without an amount, there is no budget from this month on.
    .addColumn("amount", "bigint", (column) => column.check(sql`amount > 0`))
    .addColumn("is_sample", "boolean", (column) => column.notNull())
    .addPrimaryKeyConstraint("budgets_pkey", ["owner_id", "currency", "month"])
    .execute();

  // People who are here already start with the same categories as new ones.
  for (const [kind, names] of Object.entries(firstMoneyCategories)) {
    for (const name of names) {
      await sql`
        insert into ${sql.id(schemaName, "categories")} (id, owner_id, kind, name, created_at)
        select gen_random_uuid(), id, ${kind}, ${name}, now() from ${sql.id(schemaName, "users")}`.execute(db);
    }
  }
}

export async function down(db: Kysely<unknown>): Promise<void> {
  for (const table of newestFirst) await db.schema.dropTable(table).execute();
  await sql`delete from ${sql.id(schemaName, "categories")} where kind <> 'todo'`.execute(db);
  // Goes with its index.
  await db.schema.alterTable("categories").dropColumn("kind").execute();
  await db.schema.createIndex("categories_owner_id_name").unique().on("categories").columns(["owner_id", sql`lower(name)`]).execute();
}
