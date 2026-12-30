import type { Server } from "node:http";
import type { INestApplication, Type } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import { MemoryAuthProvider } from "../../src/adapters/memory/auth-provider.ts";
import { createMemoryDatabase } from "../../src/adapters/memory/database.ts";
import { MemoryEmailSender } from "../../src/adapters/memory/email-sender.ts";
import { MemoryFileStorage } from "../../src/adapters/memory/file-storage.ts";
import { AppModule } from "../../src/app.module.ts";
import { setUpApp } from "../../src/app.setup.ts";
import { SETTINGS } from "../../src/config/config.module.ts";
import { readSettings, type Settings } from "../../src/config/settings.ts";
import type { AuthProvider } from "../../src/ports/auth-provider.ts";
import type { Database } from "../../src/ports/database.ts";
import type { EmailSender } from "../../src/ports/email-sender.ts";
import type { FileStorage } from "../../src/ports/file-storage.ts";
import { AUTH_PROVIDER, DATABASE, EMAIL_SENDER, FILE_STORAGE } from "../../src/ports/tokens.ts";

interface Options {
  /** Routes that only a test needs. */
  controllers?: Type[];
  database?: Database;
  auth?: AuthProvider;
  emails?: EmailSender;
  files?: FileStorage;
  settings?: Partial<Settings>;
}

/** Starts the real API with all its modules. It never reads the settings of this computer. */
export async function startApp({
  controllers = [],
  database = createMemoryDatabase(),
  auth = new MemoryAuthProvider(),
  emails = new MemoryEmailSender(),
  files = new MemoryFileStorage(),
  settings,
}: Options = {}) {
  const module = await Test.createTestingModule({ imports: [AppModule], controllers })
    .overrideProvider(SETTINGS)
    .useValue({ ...readSettings({}), refusedSignInMilliseconds: 0, ...settings })
    .overrideProvider(DATABASE)
    .useValue(database)
    .overrideProvider(AUTH_PROVIDER)
    .useValue(auth)
    .overrideProvider(EMAIL_SENDER)
    .useValue(emails)
    .overrideProvider(FILE_STORAGE)
    .useValue(files)
    .compile();
  const app = module.createNestApplication<INestApplication<Server>>();
  setUpApp(app);
  return app.init();
}
