import { Global, Inject, Logger, Module, type OnApplicationShutdown } from "@nestjs/common";
import { attachDatabasePool } from "@vercel/functions";
import { createMemoryDatabase } from "../adapters/memory/database.ts";
import { createKyselyForPool, createPool } from "../adapters/postgres/connection.ts";
import { createPostgresDatabase } from "../adapters/postgres/database.ts";
import { describeError } from "../common/errors/describe-error.ts";
import { SETTINGS } from "../config/config.module.ts";
import type { Settings } from "../config/settings.ts";
import type { Database } from "../ports/database.ts";
import { DATABASE } from "../ports/tokens.ts";

/** Picks one adapter for each interface. This is the only place that knows which company is behind it. */
@Global()
@Module({
  providers: [{ provide: DATABASE, inject: [SETTINGS], useFactory: chooseDatabase }],
  exports: [DATABASE],
})
export class InfrastructureModule implements OnApplicationShutdown {
  constructor(@Inject(DATABASE) private readonly database: Database) {}

  onApplicationShutdown(): Promise<void> {
    return this.database.close();
  }
}

function chooseDatabase({ database, isOnVercel }: Settings): Database {
  if (!database) return createMemoryDatabase();

  const logger = new Logger("Database");
  const pool = createPool(database, (error) =>
    logger.error({ message: "Lost an idle connection", error: describeError(error) }),
  );
  // Vercel stops a quiet copy of the API. This closes its connections before that, so they do not stay open for nothing.
  if (isOnVercel) attachDatabasePool(pool);
  return createPostgresDatabase(createKyselyForPool(pool));
}
