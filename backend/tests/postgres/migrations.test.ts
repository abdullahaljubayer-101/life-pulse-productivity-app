import { randomUUID } from "node:crypto";
import { firstCategories, type CategoryKind } from "@life-pulse/shared";
import { sql, type Kysely } from "kysely";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createPostgresDatabase } from "../../src/adapters/postgres/database.ts";
import { migrations } from "../../src/adapters/postgres/migrations/index.ts";
import { migrateToLatest } from "../../src/adapters/postgres/migrator.ts";
import type { Tables } from "../../src/adapters/postgres/schema.ts";
import type { User } from "../../src/ports/user-repository.ts";
import { createPgliteKysely } from "../helpers/databases.ts";
import { aPerson, noon } from "../helpers/people.ts";

describe("migrations", () => {
  let db: Kysely<Tables>;
  beforeEach(() => {
    db = createPgliteKysely();
  });
  afterEach(() => db.destroy());

  type Row = Record<string, unknown>;
  /** What an older version of the API writes. It does not know the newer columns, and the repositories of today do. */
  const insert = async (table: string, ...rows: Row[]) => {
    await (db as unknown as Kysely<Record<string, Row>>).insertInto(table).values(rows).execute();
  };
  /** A project with one to-do that has one step. */
  async function addPlans({ id: owner_id }: User, category_id: string | null) {
    const [project, todo] = [randomUUID(), randomUUID()];
    const sample = { owner_id, created_at: noon, is_sample: false };
    await insert("projects", { ...sample, id: project, name: "Trip" });
    await insert("todos", { ...sample, id: todo, project_id: project, category_id, title: "Buy milk", notes: "", priority: "normal" });
    await insert("todo_steps", { id: randomUUID(), todo_id: todo, position: 0, title: "One", is_done: false });
    return { project, todo };
  }
  async function allRows() {
    const { rows: tables } = await sql<{ name: string }>`
      select table_name as name from information_schema.tables
      where table_schema = 'life_pulse' and table_name not like 'kysely_%' order by 1`.execute(db);
    const content: Record<string, Row[]> = {};
    for (const { name } of tables) {
      const { rows } = await sql<{ row: Row }>`select to_jsonb(one) as row from ${sql.id("life_pulse", name)} as one order by ctid`.execute(db);
      content[name] = rows.map(({ row }) => row);
    }
    return content;
  }
  /** New columns and new rows are fine. What was there has to look as before. */
  async function expectSame(before: Record<string, Row[]>) {
    const after = await allRows();
    for (const [table, rows] of Object.entries(before)) {
      expect(rows.length).toBeLessThanOrEqual(after[table]!.length);
      for (const row of rows) expect(after[table]).toContainEqual(expect.objectContaining(row));
    }
  }

  it("run once each", async () => {
    expect(await migrateToLatest(db)).toEqual(Object.keys(migrations));
    expect(await migrateToLatest(db)).toEqual([]);
  });

  it("make tables only in our own schema", async () => {
    await migrateToLatest(db);
    const { rows } = await sql<{ schema: string }>`
      select distinct table_schema as schema from information_schema.tables
      where table_schema not in ('pg_catalog', 'information_schema')`.execute(db);
    expect(rows).toEqual([{ schema: "life_pulse" }]);
  });

  it("can be undone", async () => {
    await migrateToLatest(db);
    for (const migration of Object.values(migrations).reverse()) await migration.down!(db);
    const { rows } = await sql`
      select table_name from information_schema.tables
      where table_schema = 'life_pulse' and table_name not like 'kysely_%'`.execute(db);
    expect(rows).toEqual([]);
  });

  it("give the first categories to people who are here already, and leave everything else", async () => {
    await migrateToLatest(db, "0002-accounts");
    const { users, categories } = createPostgresDatabase(db).repositories;
    const [tisha, rafi] = [aPerson(), aPerson({ theme: "dark" })];
    for (const person of [tisha, rafi]) await users.create(person);

    expect(await migrateToLatest(db, "0003-todos")).toEqual(["0003-todos"]);
    expect([await users.find(tisha.id), await users.find(rafi.id)]).toEqual([tisha, rafi]);
    for (const { id } of [tisha, rafi]) {
      expect((await categories.list(id)).map(({ name }) => name).sort()).toEqual([...firstCategories.todo].sort());
    }
  });

  it("give the first money categories to people who have to-dos already, and leave every row as it is", async () => {
    await migrateToLatest(db, "0003-todos");
    const { users, categories } = createPostgresDatabase(db).repositories;
    const [tisha, rafi] = [aPerson(), aPerson()];
    for (const person of [tisha, rafi]) await users.create(person);
    const row = { owner_id: tisha.id, created_at: noon };
    const food = randomUUID();
    await insert("categories", { ...row, id: randomUUID(), name: "Home" }, { ...row, id: food, name: "Food" });
    await addPlans(tisha, food);
    await addPlans(rafi, null);
    const before = await allRows();

    expect(await migrateToLatest(db, "0004-habits-money")).toEqual(["0004-habits-money"]);
    await expectSame(before);
    const names = async (person: User, kind: CategoryKind) =>
      (await categories.list(person.id)).flatMap((one) => (one.kind === kind ? [one.name] : [])).sort();
    expect(await names(tisha, "todo")).toEqual(["Food", "Home"]);
    expect(await names(rafi, "todo")).toEqual([]);
    for (const person of [tisha, rafi]) {
      expect(await names(person, "spending")).toEqual([...firstCategories.spending].sort());
      expect(await names(person, "income")).toEqual([...firstCategories.income].sort());
    }

    // The older version stays live until the new one takes its place.
    await insert("categories", { ...row, id: randomUUID(), name: "Rent" });
    expect(await names(tisha, "todo")).toEqual(["Food", "Home", "Rent"]);
  });

  it("prepare everything for phones without internet, and leave every row as it is", async () => {
    await migrateToLatest(db, "0004-habits-money");
    const database = createPostgresDatabase(db);
    const { users, sync, todos, projects, habits } = database.repositories;
    const tisha = aPerson();
    await users.create(tisha);
    const plans = await addPlans(tisha, null);
    const habit = randomUUID();
    const sample = { created_at: noon, is_sample: false };
    await insert("habits", { ...sample, id: habit, owner_id: tisha.id, name: "Read", goal: 1, unit: "", round: 1 });
    const day = { habit_id: habit, count: 1, goal: 1, round: 1, tap_ids: [] };
    await insert("habit_days", { ...day, day: "2027-01-09" });
    await insert("money_entries", { ...sample, id: randomUUID(), owner_id: tisha.id, kind: "spending", amount: 5, currency: "BDT", note: "", day: "2027-01-09" });
    await insert("budgets", { owner_id: tisha.id, currency: "BDT", month: "2027-01-01", amount: 5, is_sample: false });
    const before = await allRows();

    expect(await migrateToLatest(db, "0005-sync")).toEqual(["0005-sync"]);
    await expectSame(before);
    await migrateToLatest(db);
    expect(await sync.state(tisha.id)).toEqual({ version: 0, prunedVersion: 0 });
    expect(await todos.find(tisha.id, plans.todo)).toMatchObject({ title: "Buy milk", fieldTimes: {} });

    // The version of the API that is still live knows nothing of all this. A phone notices its changes all the same.
    const all = async (from: number) => ({ from, to: (await sync.state(tisha.id)).version, after: "", limit: 100 });
    await insert("habit_days", { ...day, day: "2027-01-10" });
    expect(await habits.listChangedDays(tisha.id, await all(0))).toMatchObject([{ habitId: habit, day: "2027-01-10", tickedAt: null }]);
    const now = await sync.state(tisha.id);
    await sql`delete from life_pulse.projects where id = ${plans.project}`.execute(db);
    expect((await todos.listChanged(tisha.id, await all(now.version))).map(({ id, projectId }) => [id, projectId])).toEqual([[plans.todo, null]]);
    expect(await sync.listDeletions(tisha.id, await all(now.version))).toEqual([{ kind: "projects", key: plans.project }]);
    expect(await projects.list([tisha.id])).toEqual([]);

    // Nothing in the new tables holds up the end of an account.
    await users.remove(tisha.id);
    for (const rows of Object.values(await allRows())) expect(rows).toEqual([]);
  });

  it("make room for groups, leave every row as it is, and the version of the API that is still live goes on", async () => {
    await migrateToLatest(db, "0005-sync");
    const person = (id: string, change: Row = {}): Row => ({
      ...{ id, kind: "real", auth_subject: id, email: "a@example.com", name: "Tisha", time_zone: "Asia/Dhaka" },
      ...{ currency: "BDT", theme: "system", created_at: noon, ...change },
    });
    const [tisha, visit, nadia] = [randomUUID(), randomUUID(), randomUUID()];
    await insert("users", person(tisha));
    await insert("visits", { id: visit, created_at: noon, ends_at: noon });
    await insert("users", person(nadia, { kind: "demo", auth_subject: null, visit_id: visit }));
    for (const id of [tisha, nadia]) await addPlans({ id } as User, null);
    const before = await allRows();

    expect(await migrateToLatest(db, "0006-groups")).toEqual(["0006-groups"]);
    await expectSame(before);
    const { owners } = await allRows();
    expect(owners!.map(({ id }) => id).sort()).toEqual([tisha, nadia].sort());

    // What the older version does: a new account, new plans, a deleted photo, a visit that ends, and a deleted account.
    const rafi = randomUUID();
    await insert("users", person(rafi));
    const plans = await addPlans({ id: rafi } as User, null);
    await sql`update life_pulse.todos set title = 'Buy tea', owner_id = ${rafi} where id = ${plans.todo}`.execute(db);
    await sql`delete from life_pulse.projects where id = ${plans.project}`.execute(db);
    expect((await allRows()).sync_deletions).toMatchObject([{ owner_id: rafi, kind: "projects", row_key: plans.project }]);
    await insert("files", { id: randomUUID(), owner_id: rafi, storage_key: "photos/one", type: "image/webp", size: 1, width: 1, height: 1, created_at: noon });
    await sql`
      with released as (delete from life_pulse.files where owner_id = ${rafi} returning storage_key)
      insert into life_pulse.file_removals (storage_key, remove_after) select storage_key, now() from released`.execute(db);
    expect((await allRows()).file_removals).toMatchObject([{ storage_key: "photos/one" }]);
    await sql`delete from life_pulse.visits where id = ${visit}`.execute(db);
    for (const id of [tisha, rafi]) await sql`delete from life_pulse.users where id = ${id}`.execute(db);
    const { file_removals: listed, ...rest } = await allRows();
    expect(listed).toHaveLength(1);
    for (const rows of Object.values(rest)) expect(rows).toEqual([]);
  });

  it("are missed by the health check until they have run", async () => {
    const database = createPostgresDatabase(db);
    await expect(database.check()).rejects.toThrow("does not exist");
    await migrateToLatest(db);
    await expect(database.check()).resolves.toBeUndefined();
  });
});
