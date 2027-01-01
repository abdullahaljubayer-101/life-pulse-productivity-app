import { readFileSync } from "node:fs";
import { join } from "node:path";
import pg from "pg";
import { connect } from "../../src/adapters/supabase/client.ts";
import { realtimeDatabaseUrl, startProject, testJwtSecret, testPublishableKey, testSecretKey } from "../helpers/supabase-servers.ts";

// The test servers of Supabase as one project at a fixed address, so a browser or an emulator can use the whole app with
// them. Start the servers first with `npm run supabase`. It then prints the settings for the API.

const port = 54321;
const project = await startProject(port);

const { error } = await connect({ url: project.url, secretKey: testSecretKey }).storage.createBucket("life-pulse", { public: false, allowedMimeTypes: ["image/webp"] });
if (error && !/exists/i.test(error.message)) throw error;

const database = new pg.Client({ connectionString: realtimeDatabaseUrl });
await database.connect();
await database.query(readFileSync(join(import.meta.dirname, "../../database/realtime.sql"), "utf8"));
await database.end();

console.log(`SUPABASE_URL=${project.url}
SUPABASE_SECRET_KEY=${testSecretKey}
SUPABASE_JWT_SECRET=${testJwtSecret}
SUPABASE_PUBLISHABLE_KEY=${testPublishableKey}`);
