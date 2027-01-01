import { sql, type Insertable, type Kysely, type Selectable, type Updateable } from "kysely";
import type { HabitChange, HabitRepository, HabitWithDays, StoredHabit, StoredHabitDay } from "../../../ports/habit-repository.ts";
import type { HabitDayTable, HabitTable, Tables } from "../schema.ts";
import { anywhere, dayAsText, timeAsText } from "./days.ts";
import { idOf, isChanged, plainText } from "./sync.ts";

export function createHabitRepository(db: Kysely<Tables>): HabitRepository {
  const select = (ownerId: string) =>
    db
      .selectFrom("habits")
      .select(["id", "owner_id", "name", "goal", "unit", "round", "stopped_at", "created_at", "is_sample", "changed_at", "field_times"])
      .select(timeAsText("reminder_time").as("reminder_time"))
      .where("owner_id", "=", ownerId);

  /** Two questions for all habits together, and not two for each. */
  async function withDays(rows: Row[], since: string): Promise<HabitWithDays[]> {
    if (rows.length === 0) return [];
    const ids = rows.map(({ id }) => id);
    const days = await db
      .selectFrom("habit_days")
      .select(["habit_id", "count", "goal", "round", "tap_ids", "ticked_at"])
      .select(dayAsText("day").$notNull().as("day"))
      .where("habit_id", "in", ids)
      .where("day", ">=", since)
      .orderBy("habit_days.day")
      .execute();
    const streaks = new Map((await streaksOf(db, ids, since)).map((one) => [one.habit_id, one]));
    return rows.map((row) => ({
      ...toHabit(row),
      days: days.filter(({ habit_id }) => habit_id === row.id).map(toDay),
      streakBefore: Number(streaks.get(row.id)?.streak_before ?? 0),
      longestStreak: Number(streaks.get(row.id)?.longest_streak ?? 0),
    }));
  }

  const find = async (ownerId: string, id: string, since: string) =>
    (await withDays(await select(ownerId).where("id", "=", id).execute(), since))[0] ?? null;

  return {
    async add(habits) {
      if (habits.length === 0) return true;
      const added = await db.insertInto("habits").values(habits.map(toRow)).onConflict((conflict) => conflict.column("id").doNothing()).returning("id").execute();
      const isNew = new Set(added.map(({ id }) => id));
      const days = habits.filter(({ id }) => isNew.has(id)).flatMap(({ id, days }) => days.map((day) => toDayRow(id, day)));
      if (days.length > 0) await db.insertInto("habit_days").values(days).execute();
      return added.length === habits.length;
    },

    find,

    async findToChange(ownerId, id, since) {
      // Two steps: the first one waits for other requests, and only then the second one reads what they have left.
      const own = db.selectFrom("habits").select("id").where("id", "=", id).where("owner_id", "=", ownerId);
      return (await own.forUpdate().executeTakeFirst()) ? find(ownerId, id, since) : null;
    },

    async list(ownerId, since) {
      return withDays(await select(ownerId).orderBy("created_at").orderBy("id").execute(), since);
    },

    async listChanged(ownerId, changed) {
      const key = idOf("habits");
      const rows = await select(ownerId).where(isChanged("habits", key, changed)).orderBy(plainText(key)).limit(changed.limit).execute();
      return rows.map(toHabit);
    },

    async listChangedDays(ownerId, changed) {
      const key = sql`habit_days.habit_id::text || ' ' || habit_days.day::text`;
      const rows = await db
        .selectFrom("habit_days")
        .innerJoin("habits", "habits.id", "habit_days.habit_id")
        .select(["habit_days.habit_id", "habit_days.count", "habit_days.goal", "habit_days.round", "habit_days.tap_ids", "habit_days.ticked_at"])
        .select(dayAsText("habit_days.day").$notNull().as("day"))
        .where("habits.owner_id", "=", ownerId)
        .where(isChanged("habit_days", key, changed))
        .orderBy(plainText(key))
        .limit(changed.limit)
        .execute();
      return rows.map((row) => ({ ...toDay(row), habitId: row.habit_id }));
    },

    async listOfDays(ownerId, from, to) {
      const habits = await select(ownerId).orderBy("created_at").orderBy("id").execute();
      const days = await db
        .selectFrom("habit_days")
        .innerJoin("habits", "habits.id", "habit_days.habit_id")
        .select(["habit_days.habit_id", "habit_days.count", "habit_days.goal"])
        .select(dayAsText("habit_days.day").$notNull().as("day"))
        .where("habits.owner_id", "=", ownerId)
        .where("habit_days.day", ">=", from)
        .where("habit_days.day", "<=", to)
        .where("habit_days.count", ">", 0)
        .orderBy("habit_days.day")
        .execute();
      return habits.map((row) => ({
        ...toHabit(row),
        days: days.filter(({ habit_id }) => habit_id === row.id).map(({ day, count, goal }) => ({ day, count, goal })),
      }));
    },

    async search(ownerId, text, since, limit) {
      const rows = await select(ownerId)
        .where("name", "ilike", anywhere(text))
        .orderBy(({ eb }) => eb("stopped_at", "is not", null))
        .orderBy("created_at", "desc")
        .limit(limit)
        .execute();
      return withDays(rows, since);
    },

    async count(ownerId) {
      const { count } = await db
        .selectFrom("habits")
        .select(({ fn }) => fn.countAll<string>().as("count"))
        .where("owner_id", "=", ownerId)
        .executeTakeFirstOrThrow();
      return Number(count);
    },

    async change(ownerId, id, change) {
      // Not empty, because an update without a value is no valid statement.
      const { numUpdatedRows } = await db
        .updateTable("habits")
        .set({ owner_id: ownerId, ...toChangedColumns(change) })
        .where("id", "=", id)
        .where("owner_id", "=", ownerId)
        .executeTakeFirst();
      return numUpdatedRows > 0n;
    },

    async saveDays(ownerId, id, days) {
      const own = await db.selectFrom("habits").select("id").where("id", "=", id).where("owner_id", "=", ownerId).executeTakeFirst();
      if (!own || days.length === 0) return;
      await db
        .insertInto("habit_days")
        .values(days.map((day) => toDayRow(id, day)))
        .onConflict((conflict) =>
          conflict.columns(["habit_id", "day"]).doUpdateSet((row) => ({
            count: row.ref("excluded.count"),
            goal: row.ref("excluded.goal"),
            round: row.ref("excluded.round"),
            tap_ids: row.ref("excluded.tap_ids"),
            ticked_at: row.ref("excluded.ticked_at"),
          })),
        )
        .execute();
    },

    async remove(ownerId, id) {
      const { numDeletedRows } = await db
        .deleteFrom("habits")
        .where("id", "=", id)
        .where("owner_id", "=", ownerId)
        .executeTakeFirst();
      return numDeletedRows > 0n;
    },

    async countSamples(ownerId) {
      const { all, changed } = await db
        .selectFrom("habits")
        .select(({ fn }) => [fn.countAll<string>().as("all"), fn.count<string>("changed_at").as("changed")])
        .where("owner_id", "=", ownerId)
        .where("is_sample", "=", true)
        .executeTakeFirstOrThrow();
      return { all: Number(all), changed: Number(changed) };
    },

    async removeSamples(ownerId) {
      await db.deleteFrom("habits").where("owner_id", "=", ownerId).where("is_sample", "=", true).execute();
    },
  };
}

/**
 * Finds the days in a row. When each done day gets a number, the day minus its number is the same for all days of one
 * row, and another one after a gap.
 */
function streaksOf(db: Kysely<Tables>, ids: string[], since: string) {
  return db
    .with("done", (part) =>
      part
        .selectFrom("habit_days")
        .select(["habit_id", "round", "day"])
        .select(sql<string>`day - (row_number() over (partition by habit_id, round order by day))::int`.as("start"))
        .where("habit_id", "in", ids)
        .whereRef("count", ">=", "goal"),
    )
    .with("streaks", (part) =>
      part
        .selectFrom("done")
        .select(["habit_id", "round"])
        .select(({ fn }) => fn.countAll().as("length"))
        .select(sql<string>`min(day)`.as("first_day"))
        .select(sql<string>`max(day)`.as("last_day"))
        .groupBy(["habit_id", "round", "start"]),
    )
    .selectFrom("streaks")
    .innerJoin("habits", "habits.id", "streaks.habit_id")
    .select("streaks.habit_id")
    .select(sql<string>`max(streaks.length)`.as("longest_streak"))
    .select(
      sql<string | null>`max(${sql.val(since)}::date - streaks.first_day) filter (
        where streaks.round = habits.round and streaks.first_day < ${sql.val(since)}::date and streaks.last_day >= ${sql.val(since)}::date - 1
      )`.as("streak_before"),
    )
    .groupBy("streaks.habit_id")
    .execute();
}

type Row = Omit<Selectable<HabitTable>, "reminder_time" | "version"> & { reminder_time: string | null };
type DayRow = Omit<Selectable<HabitDayTable>, "day" | "habit_id" | "version"> & { day: string };

const toHabit = (row: Row): StoredHabit => ({
  id: row.id,
  ownerId: row.owner_id,
  name: row.name,
  goal: row.goal,
  unit: row.unit,
  reminderTime: row.reminder_time,
  round: row.round,
  stoppedAt: row.stopped_at,
  createdAt: row.created_at,
  isSample: row.is_sample,
  changedAt: row.changed_at,
  fieldTimes: row.field_times,
});

const toRow = (habit: StoredHabit): Insertable<HabitTable> => ({
  id: habit.id,
  owner_id: habit.ownerId,
  name: habit.name,
  goal: habit.goal,
  unit: habit.unit,
  reminder_time: habit.reminderTime,
  round: habit.round,
  stopped_at: habit.stoppedAt,
  created_at: habit.createdAt,
  is_sample: habit.isSample,
  changed_at: habit.changedAt,
  field_times: JSON.stringify(habit.fieldTimes),
});

const toDay = ({ day, count, goal, round, tap_ids, ticked_at }: DayRow): StoredHabitDay => ({
  day,
  count,
  goal,
  round,
  tapIds: tap_ids,
  tickedAt: ticked_at,
});
const toDayRow = (habitId: string, { day, count, goal, round, tapIds, tickedAt }: StoredHabitDay): Insertable<HabitDayTable> => ({
  habit_id: habitId,
  day,
  count,
  goal,
  round,
  tap_ids: tapIds,
  ticked_at: tickedAt,
});

function toChangedColumns({ name, goal, unit, reminderTime, round, stoppedAt, changedAt, fieldTimes }: HabitChange): Updateable<HabitTable> {
  return {
    ...(name !== undefined && { name }),
    ...(goal !== undefined && { goal }),
    ...(unit !== undefined && { unit }),
    ...(reminderTime !== undefined && { reminder_time: reminderTime }),
    ...(round !== undefined && { round }),
    ...(stoppedAt !== undefined && { stopped_at: stoppedAt }),
    ...(changedAt !== undefined && { changed_at: changedAt }),
    ...(fieldTimes !== undefined && { field_times: JSON.stringify(fieldTimes) }),
  };
}
