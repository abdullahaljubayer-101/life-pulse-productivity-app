import { randomUUID } from "node:crypto";
import { firstCategories, type CategoryKind } from "@life-pulse/shared";
import { sql, type Kysely } from "kysely";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createPostgresDatabase } from "../../src/adapters/postgres/database.ts";
import { migrations } from "../../src/adapters/postgres/migrations/index.ts";
import { migrateToLatest } from "../../src/adapters/postgres/migrator.ts";
import type { CategoryTable, Tables } from "../../src/adapters/postgres/schema.ts";
import type { User } from "../../src/ports/user-repository.ts";
import { createPgliteKysely } from "../helpers/databases.ts";
import { aPerson, noon } from "../helpers/people.ts";
import { aProject, aStep, aTodo } from "../helpers/todos.ts";

describe("migrations", () => {
  let db: Kysely<Tables>;
  beforeEach(() => {
    db = createPgliteKysely();
  });
  afterEach(() => db.destroy());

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
    const { users, projects, todos, categories } = createPostgresDatabase(db).repositories;
    const [tisha, rafi] = [aPerson(), aPerson()];
    for (const person of [tisha, rafi]) await users.create(person);
    // What the version of the API before this one writes. It does not know the kind.
    const [home, food] = [randomUUID(), randomUUID()];
    const older = db as unknown as Kysely<{ categories: Omit<CategoryTable, "kind"> }>;
    const row = { owner_id: tisha.id, created_at: noon };
    await older.insertInto("categories").values([{ ...row, id: home, name: "Home" }, { ...row, id: food, name: "Food" }]).execute();
    const trip = aProject(tisha);
    await projects.add([trip]);
    await todos.add([aTodo(tisha, { categoryId: food, projectId: trip.id, steps: [aStep("one")] }), aTodo(rafi, { completedAt: noon })]);
    const before = [await users.find(tisha.id), await todos.listAll(tisha.id), await todos.listAll(rafi.id), await projects.list(tisha.id)];

    expect(await migrateToLatest(db)).toEqual(["0004-habits-money"]);
    expect([await users.find(tisha.id), await todos.listAll(tisha.id), await todos.listAll(rafi.id), await projects.list(tisha.id)]).toEqual(before);
    const names = async (person: User, kind: CategoryKind) =>
      (await categories.list(person.id)).flatMap((one) => (one.kind === kind ? [one.name] : [])).sort();
    expect(await names(tisha, "todo")).toEqual(["Food", "Home"]);
    expect(await names(rafi, "todo")).toEqual([]);
    for (const person of [tisha, rafi]) {
      expect(await names(person, "spending")).toEqual([...firstCategories.spending].sort());
      expect(await names(person, "income")).toEqual([...firstCategories.income].sort());
    }

    // The older version stays live until the new one takes its place.
    await older.insertInto("categories").values({ ...row, id: randomUUID(), name: "Rent" }).execute();
    expect(await names(tisha, "todo")).toEqual(["Food", "Home", "Rent"]);
  });

  it("are missed by the health check until they have run", async () => {
    const database = createPostgresDatabase(db);
    await expect(database.check()).rejects.toThrow("does not exist");
    await migrateToLatest(db);
    await expect(database.check()).resolves.toBeUndefined();
  });
});
