import { createKyselyForPool, createPool } from "../src/adapters/postgres/connection.ts";
import { migrateToLatest } from "../src/adapters/postgres/migrator.ts";
import { readMigrationSettings } from "../src/config/settings.ts";

// Brings the tables up to date: npm run migrate --workspace backend
// It reads MIGRATION_DATABASE_URL and DATABASE_CA_CERT, see .env.example.

const db = createKyselyForPool(
  createPool(readMigrationSettings(process.env), (error) => console.error(error.message)),
);
try {
  const names = await migrateToLatest(db);
  console.log(names.length > 0 ? `Done: ${names.join(", ")}` : "Everything was already up to date.");
} finally {
  await db.destroy();
}
