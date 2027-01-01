import { firstDayOf, monthAfter, type Currency } from "@life-pulse/shared";
import { sql, type Insertable, type Kysely, type SelectQueryBuilder } from "kysely";
import type { EntryWithCategory, MoneyRepository, StoredBudget, StoredEntry } from "../../../ports/money-repository.ts";
import type { MoneyEntryTable, Tables } from "../schema.ts";
import { anywhere, dayAsText, timeAsText } from "./days.ts";
import { idOf, isChanged, plainText } from "./sync.ts";

// Postgres hands out a `bigint` as text, because it can be bigger than a number of JavaScript. The biggest amount and the
// number of entries are limited, so every sum still fits, and `Number` changes nothing.

export function createMoneyRepository(db: Kysely<Tables>): MoneyRepository {
  const select = (ownerId: string) => selectEntries(db).where("money_entries.owner_id", "=", ownerId);
  const ofMonths = <Row>(query: SelectQueryBuilder<Tables, "money_entries", Row>, first: string, last: string) =>
    query.where("money_entries.day", ">=", firstDayOf(first)).where("money_entries.day", "<", firstDayOf(monthAfter(last)));
  const selectBudgets = (ownerId: string) =>
    db
      .selectFrom("budgets")
      .select(["owner_id", "currency", "amount", "is_sample", "changed_at"])
      .select(sql<string>`to_char(month, 'YYYY-MM')`.as("in_month"))
      .where("owner_id", "=", ownerId);

  return {
    async add(entries) {
      if (entries.length === 0) return true;
      const added = await db.insertInto("money_entries").values(entries.map(toRow)).onConflict((conflict) => conflict.column("id").doNothing()).returning("id").execute();
      return added.length === entries.length;
    },

    async find(ownerId, id) {
      const row = await select(ownerId).where("money_entries.id", "=", id).executeTakeFirst();
      return row ? toEntry(row) : null;
    },

    async listAll(ownerId) {
      return (await select(ownerId).execute()).map(toEntry);
    },

    async listChanged(ownerId, changed) {
      const key = idOf("money_entries");
      const rows = await select(ownerId).where(isChanged("money_entries", key, changed)).orderBy(plainText(key)).limit(changed.limit).execute();
      return rows.map(toEntry);
    },

    async listOfDays(ownerId, from, to, currency) {
      const rows = await select(ownerId)
        .where("money_entries.day", ">=", from)
        .where("money_entries.day", "<=", to)
        .$if(currency !== undefined, (query) => query.where("money_entries.currency", "=", currency!))
        .execute();
      return rows.map(toEntry);
    },

    async search(ownerId, text, limit) {
      const wanted = anywhere(text);
      const rows = await select(ownerId)
        .where((entry) => entry.or([entry("money_entries.note", "ilike", wanted), entry("categories.name", "ilike", wanted)]))
        .orderBy("money_entries.day", "desc")
        .orderBy("money_entries.created_at", "desc")
        .limit(limit)
        .execute();
      return rows.map(toEntry);
    },

    async count(ownerId) {
      const { count } = await db
        .selectFrom("money_entries")
        .select(({ fn }) => fn.countAll<string>().as("count"))
        .where("owner_id", "=", ownerId)
        .executeTakeFirstOrThrow();
      return Number(count);
    },

    async sumsOfMonths(ownerId, currency, first, last) {
      const month = sql<string>`to_char(day, 'YYYY-MM')`;
      const rows = await ofMonths(
        db
          .selectFrom("money_entries")
          .select(month.as("in_month"))
          .select([sumOf("spending").as("spent"), sumOf("income").as("income")])
          .where("owner_id", "=", ownerId)
          .where("currency", "=", currency),
        first,
        last,
      )
        .groupBy(month)
        .orderBy(month)
        .execute();
      return rows.map(({ in_month, spent, income }) => ({ month: in_month, spent: Number(spent), income: Number(income) }));
    },

    async spentByCategory(ownerId, currency, month) {
      const sums = ofMonths(
        db
          .selectFrom("money_entries")
          .select("category_id")
          .select(sumOf("spending").as("spent"))
          .where("owner_id", "=", ownerId)
          .where("currency", "=", currency)
          .where("kind", "=", "spending"),
        month,
        month,
      ).groupBy("category_id");
      const rows = await db
        .selectFrom(sums.as("sums"))
        .leftJoin("categories", "categories.id", "sums.category_id")
        .select(["categories.id", "categories.name", "sums.spent"])
        .orderBy("sums.spent", "desc")
        .orderBy(sql`coalesce(categories.name, '')`)
        .execute();
      return rows.map(({ id, name, spent }) => ({ category: named(id, name), spent: Number(spent) }));
    },

    async currencies(ownerId) {
      const rows = await db
        .selectFrom("money_entries")
        .select("currency")
        .distinct()
        .where("owner_id", "=", ownerId)
        .orderBy("currency")
        .execute();
      return rows.map(({ currency }) => currency);
    },

    async change(ownerId, id, { categoryId, changedAt, fieldTimes, ...change }) {
      const { numUpdatedRows } = await db
        .updateTable("money_entries")
        // The names that are left are the same in the table.
        .set({
          ...change,
          changed_at: changedAt,
          ...(categoryId !== undefined && { category_id: categoryId }),
          ...(fieldTimes !== undefined && { field_times: JSON.stringify(fieldTimes) }),
        })
        .where("id", "=", id)
        .where("owner_id", "=", ownerId)
        .executeTakeFirst();
      return numUpdatedRows > 0n;
    },

    async remove(ownerId, id) {
      const { numDeletedRows } = await db
        .deleteFrom("money_entries")
        .where("id", "=", id)
        .where("owner_id", "=", ownerId)
        .executeTakeFirst();
      return numDeletedRows > 0n;
    },

    async setBudget({ ownerId, currency, month, amount, isSample, changedAt }) {
      await db
        .insertInto("budgets")
        .values({ owner_id: ownerId, currency, month: firstDayOf(month), amount, is_sample: isSample, changed_at: changedAt })
        .onConflict((conflict) =>
          conflict.columns(["owner_id", "currency", "month"]).doUpdateSet({ amount, is_sample: isSample, changed_at: changedAt }),
        )
        .execute();
    },

    async findBudget(ownerId, currency, month) {
      const row = await selectBudgets(ownerId)
        .where("currency", "=", currency)
        .where("month", "<=", firstDayOf(month))
        .orderBy("budgets.month", "desc")
        .limit(1)
        .executeTakeFirst();
      return row ? toBudget(row) : null;
    },

    async listBudgets(ownerId) {
      return (await selectBudgets(ownerId).orderBy("currency").orderBy("budgets.month").execute()).map(toBudget);
    },

    async listChangedBudgets(ownerId, changed) {
      const key = sql`currency || ' ' || to_char(month, 'YYYY-MM')`;
      const rows = await selectBudgets(ownerId).where(isChanged("budgets", key, changed)).orderBy(plainText(key)).limit(changed.limit).execute();
      return rows.map(toBudget);
    },

    async countSamples(ownerId) {
      const { all, changed } = await db
        .selectFrom("money_entries")
        .select(({ fn }) => [fn.countAll<string>().as("all"), fn.count<string>("changed_at").as("changed")])
        .where("owner_id", "=", ownerId)
        .where("is_sample", "=", true)
        .executeTakeFirstOrThrow();
      return { all: Number(all), changed: Number(changed) };
    },

    async removeSamples(ownerId) {
      await db.deleteFrom("money_entries").where("owner_id", "=", ownerId).where("is_sample", "=", true).execute();
      await db.deleteFrom("budgets").where("owner_id", "=", ownerId).where("is_sample", "=", true).execute();
    },
  };
}

const sumOf = (kind: StoredEntry["kind"]) => sql<string>`coalesce(sum(amount) filter (where kind = ${kind}), 0)`;

function selectEntries(db: Kysely<Tables>) {
  return db
    .selectFrom("money_entries")
    .leftJoin("categories", "categories.id", "money_entries.category_id")
    .select([
      "money_entries.id",
      "money_entries.owner_id",
      "money_entries.kind",
      "money_entries.amount",
      "money_entries.currency",
      "money_entries.category_id",
      "categories.name as category_name",
      "money_entries.note",
      "money_entries.created_at",
      "money_entries.is_sample",
      "money_entries.changed_at",
      "money_entries.field_times",
    ])
    .select([dayAsText("money_entries.day").$notNull().as("day"), timeAsText("money_entries.time").as("time")]);
}
type Row = Awaited<ReturnType<ReturnType<typeof selectEntries>["executeTakeFirstOrThrow"]>>;

const named = (id: string | null, name: string | null) => (id !== null && name !== null ? { id, name } : null);

const toEntry = (row: Row): EntryWithCategory => ({
  id: row.id,
  ownerId: row.owner_id,
  kind: row.kind,
  amount: Number(row.amount),
  currency: row.currency,
  categoryId: row.category_id,
  category: named(row.category_id, row.category_name),
  note: row.note,
  day: row.day,
  time: row.time,
  createdAt: row.created_at,
  isSample: row.is_sample,
  changedAt: row.changed_at,
  fieldTimes: row.field_times,
});

const toRow = (entry: StoredEntry): Insertable<MoneyEntryTable> => ({
  id: entry.id,
  owner_id: entry.ownerId,
  kind: entry.kind,
  amount: entry.amount,
  currency: entry.currency,
  category_id: entry.categoryId,
  note: entry.note,
  day: entry.day,
  time: entry.time,
  created_at: entry.createdAt,
  is_sample: entry.isSample,
  changed_at: entry.changedAt,
  field_times: JSON.stringify(entry.fieldTimes),
});

interface BudgetRow {
  owner_id: string;
  currency: Currency;
  amount: string | null;
  is_sample: boolean;
  changed_at: Date | null;
  in_month: string;
}
const toBudget = ({ owner_id, currency, amount, is_sample, changed_at, in_month }: BudgetRow): StoredBudget => ({
  ownerId: owner_id,
  currency,
  month: in_month,
  amount: amount === null ? null : Number(amount),
  isSample: is_sample,
  changedAt: changed_at,
});
