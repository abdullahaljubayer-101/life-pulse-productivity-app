import { createInterface } from "node:readline/promises";
import { createKyselyForPool, createPool } from "../src/adapters/postgres/connection.ts";
import { createPostgresDatabase } from "../src/adapters/postgres/database.ts";
import { SupabaseFileStorage } from "../src/adapters/supabase/file-storage.ts";
import { readMigrationSettings, readSettings } from "../src/config/settings.ts";
import { byHand } from "../src/moderation/by-hand.ts";

// After a report: shows or deletes a message, or locks an account. See "A reported message" in docs/HANDOVER.md.
// It reads the same settings as scripts/migrate.ts, and for a look at a photo also SUPABASE_URL and SUPABASE_SECRET_KEY.

const { supabase } = readSettings(process.env);
const database = createPostgresDatabase(createKyselyForPool(createPool(readMigrationSettings(process.env), (error) => console.error(error.message))));
try {
  const { description, run } = await byHand(database, supabase ? new SupabaseFileStorage(supabase, "life-pulse") : null, process.argv.slice(2));
  console.log(description.join("\n"));
  if (run) {
    const terminal = createInterface({ input: process.stdin, output: process.stdout });
    const answer = await terminal.question('\nType "yes" to do it: ');
    terminal.close();
    console.log(answer.trim().toLowerCase() === "yes" ? await run() : "Nothing was changed.");
  }
} catch (error) {
  console.error((error as Error).message);
  process.exitCode = 1;
} finally {
  await database.close();
}
