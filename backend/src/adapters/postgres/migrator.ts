import type { Kysely } from "kysely";
import { Migrator } from "kysely/migration";
import { migrations } from "./migrations/index.ts";
import { schemaName, type Tables } from "./schema.ts";

/**
 * Runs all new migrations and returns their names, or only those up to `last`. Kysely remembers in the database which ones have run.
 * Two runs at the same time are safe, because the second one waits for the first.
 */
export async function migrateToLatest(db: Kysely<Tables>, last = Object.keys(migrations).at(-1)!): Promise<string[]> {
  const migrator = new Migrator({
    db,
    provider: { getMigrations: () => Promise.resolve(migrations) },
    migrationTableSchema: schemaName,
  });
  const { error, results = [] } = await migrator.migrateTo(last);
  if (error) {
    const failed = results.find((result) => result.status === "Error");
    throw new Error(`Migration ${failed?.migrationName ?? "setup"} failed`, { cause: error });
  }
  return results.map((result) => result.migrationName);
}
