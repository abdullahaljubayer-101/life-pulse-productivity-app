// Starts the API like `npm start`, but with the live messages of live-server.mjs. Everything else stays in memory.
import "reflect-metadata";
import { Test } from "@nestjs/testing";
import { SupabaseRealtimeBroadcaster } from "../../backend/dist/adapters/supabase/realtime-broadcaster.js";
import { AppModule } from "../../backend/dist/app.module.js";
import { setUpApp } from "../../backend/dist/app.setup.js";
import { REALTIME_BROADCASTER } from "../../backend/dist/ports/tokens.js";
import { liveSettings } from "./live-server.mjs";

const module = await Test.createTestingModule({ imports: [AppModule] })
  .overrideProvider(REALTIME_BROADCASTER)
  .useValue(new SupabaseRealtimeBroadcaster(liveSettings))
  .compile();
const app = module.createNestApplication();
setUpApp(app);
await app.listen(Number(process.env.PORT));
