import { connect } from "../../src/adapters/supabase/client.ts";
import { startLiveProject, testJwtSecret, testPublishableKey, testSecretKey } from "../helpers/supabase-servers.ts";

// The test servers of Supabase as one project at a fixed address, so a browser or an emulator can use the whole app with
// them. Start the servers first with `npm run supabase`. It then prints the settings for the API.

const port = 54321;
/** An emulator finds this computer under another name. */
const host = process.env.SUPABASE_HOST ?? "localhost";
const project = await startLiveProject(port);

const { error } = await connect({ url: project.url, secretKey: testSecretKey }).storage.createBucket("life-pulse", { public: false, allowedMimeTypes: ["image/webp"] });
if (error && !/exists/i.test(error.message)) throw error;

console.log(`SUPABASE_URL=${project.url.replace("localhost", host)}
SUPABASE_SECRET_KEY=${testSecretKey}
SUPABASE_JWT_SECRET=${testJwtSecret}
SUPABASE_PUBLISHABLE_KEY=${testPublishableKey}`);
