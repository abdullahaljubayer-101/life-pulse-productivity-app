import { Kysely, PostgresDialect, WithSchemaPlugin, type Dialect } from "kysely";
import pg from "pg";
import type { DatabaseSettings } from "../../config/settings.ts";
import { schemaName, type Tables } from "./schema.ts";

/**
 * Made for a transaction pooler on serverless: few connections, closed soon after use.
 * Such a pooler does not keep prepared statements. `pg` only prepares queries that have a name, so never name one.
 */
export function createPool(
  { url, caCertificate, maxConnections }: DatabaseSettings,
  onIdleError: (error: Error) => void,
): pg.Pool {
  const pool = new pg.Pool({
    connectionString: withoutSslSettings(url),
    ssl: caCertificate ? { ca: caCertificate, rejectUnauthorized: true } : false,
    max: maxConnections,
    idleTimeoutMillis: 5_000,
    connectionTimeoutMillis: 5_000,
    query_timeout: 10_000,
  });
  // Without a listener, a connection that breaks while nobody uses it would stop the whole process.
  pool.on("error", onIdleError);
  return pool;
}

export function createKysely(dialect: Dialect): Kysely<Tables> {
  return new Kysely<Tables>({ dialect, plugins: [new WithSchemaPlugin(schemaName)] });
}

export function createKyselyForPool(pool: pg.Pool): Kysely<Tables> {
  return createKysely(new PostgresDialect({ pool }));
}

/** Settings like `sslmode` inside the address would win over `ssl` and could switch the check of the server off. */
function withoutSslSettings(url: string): string {
  const address = new URL(url);
  for (const name of [...address.searchParams.keys()]) {
    if (name.startsWith("ssl") || name === "uselibpqcompat") address.searchParams.delete(name);
  }
  return address.toString();
}
