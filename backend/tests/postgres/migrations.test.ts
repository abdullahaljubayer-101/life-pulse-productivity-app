import { firstCategories } from "@life-pulse/shared";
import { sql, type Kysely } from "kysely";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createPostgresDatabase } from "../../src/adapters/postgres/database.ts";
import { migrations } from "../../src/adapters/postgres/migrations/index.ts";
import { migrateToLatest } from "../../src/adapters/postgres/migrator.ts";
import type { Tables } from "../../src/adapters/postgres/schema.ts";
import { createPgliteKysely } from "../helpers/databases.ts";
import { aPerson } from "../helpers/people.ts";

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

    expect(await migrateToLatest(db)).toEqual(["0003-todos"]);
    expect([await users.find(tisha.id), await users.find(rafi.id)]).toEqual([tisha, rafi]);
    for (const { id } of [tisha, rafi]) {
      expect((await categories.list(id)).map(({ name }) => name).sort()).toEqual([...firstCategories].sort());
    }
  });

  it("are missed by the health check until they have run", async () => {
    const database = createPostgresDatabase(db);
    await expect(database.check()).rejects.toThrow("does not exist");
    await migrateToLatest(db);
    await expect(database.check()).resolves.toBeUndefined();
  });
});
