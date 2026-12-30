import type { Server } from "node:http";
import type { INestApplication, Type } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import { createMemoryDatabase } from "../../src/adapters/memory/database.ts";
import { AppModule } from "../../src/app.module.ts";
import { setUpApp } from "../../src/app.setup.ts";
import { SETTINGS } from "../../src/config/config.module.ts";
import { readSettings, type Settings } from "../../src/config/settings.ts";
import type { Database } from "../../src/ports/database.ts";
import { DATABASE } from "../../src/ports/tokens.ts";

interface Options {
  /** Routes that only a test needs. */
  controllers?: Type[];
  database?: Database;
  settings?: Partial<Settings>;
}

/** Starts the real API with all its modules. It never reads the settings of this computer. */
export async function startApp({ controllers = [], database = createMemoryDatabase(), settings }: Options = {}) {
  const module = await Test.createTestingModule({ imports: [AppModule], controllers })
    .overrideProvider(SETTINGS)
    .useValue({ ...readSettings({}), ...settings })
    .overrideProvider(DATABASE)
    .useValue(database)
    .compile();
  const app = module.createNestApplication<INestApplication<Server>>();
  setUpApp(app);
  return app.init();
}
