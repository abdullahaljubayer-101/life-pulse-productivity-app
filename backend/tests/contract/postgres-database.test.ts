import { sql, type Kysely } from "kysely";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createKyselyForPool, createPool } from "../../src/adapters/postgres/connection.ts";
import { createPostgresDatabase } from "../../src/adapters/postgres/database.ts";
import { migrateToLatest } from "../../src/adapters/postgres/migrator.ts";
import type { Tables } from "../../src/adapters/postgres/schema.ts";
import type { Database } from "../../src/ports/database.ts";
import { createPgliteKysely, createPreparedDatabase, testServerUrl } from "../helpers/databases.ts";
import { describeDatabase } from "./database.contract.ts";

/** Starting a database takes a second, so all tests share one and only empty it. */
async function emptied(db: Kysely<Tables>): Promise<Database> {
  await db.deleteFrom("rate_limits").execute();
  return { ...createPostgresDatabase(db), close: () => Promise.resolve() };
}

describe("inside this process", () => {
  let db: Kysely<Tables>;
  beforeAll(async () => {
    db = createPgliteKysely();
    await migrateToLatest(db);
  });
  afterAll(() => db.destroy());

  describeDatabase("Postgres", () => emptied(db));
});

// One connection, like a quiet copy of the API, and several at once.
describe.skipIf(!testServerUrl).each([1, 5])("on a server, with %i connections", (maxConnections) => {
  let prepared: Awaited<ReturnType<typeof createPreparedDatabase>>;
  let db: Kysely<Tables>;
  beforeAll(async () => {
    prepared = await createPreparedDatabase(testServerUrl!);
    db = createKyselyForPool(createPool({ url: prepared.appUrl, caCertificate: undefined, maxConnections }, () => {}));
    await migrateToLatest(db);
  });
  afterAll(async () => {
    await db.destroy();
    await prepared.drop();
  });

  it("cannot look into another app, and cannot make a schema of its own", async () => {
    await expect(sql`select * from another_app.people`.execute(db)).rejects.toThrow("permission denied");
    await expect(sql`create schema more`.execute(db)).rejects.toThrow("permission denied");
  });

  describeDatabase("Postgres", () => emptied(db));
});
