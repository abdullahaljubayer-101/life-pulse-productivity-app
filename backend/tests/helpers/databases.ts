import { randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { PGliteDialect, type Kysely } from "kysely";
import pg from "pg";
import { createKysely } from "../../src/adapters/postgres/connection.ts";
import type { Tables } from "../../src/adapters/postgres/schema.ts";

/** A real Postgres inside this process. It needs no server and no internet, and starts empty. */
export function createPgliteKysely() {
  return createKysely(new PGliteDialect({ pglite: new PGlite() }));
}

/** Address of a Postgres server where a test may create databases and roles. Without it, those tests are skipped. */
export const testServerUrl = process.env.TEST_DATABASE_URL;

const setup = readFileSync(join(import.meta.dirname, "../../database/setup.sql"), "utf8");

/** Creates a new database and prepares it with the same file as the live one. Next to it is the table of another app. */
export async function createPreparedDatabase(serverUrl: string) {
  const name = `life_pulse_test_${randomBytes(6).toString("hex")}`;
  const password = randomBytes(12).toString("hex");

  await runAsAdmin(serverUrl, [`create database ${name}`]);
  await runAsAdmin(addressWith(serverUrl, { database: name }), [
    // All test databases share one server, so each one needs a role with another name.
    setup.replaceAll("life_pulse_app", name).replace("'CHANGE_ME'", `'${password}'`),
    "create schema another_app",
    "create table another_app.people (email text)",
  ]);

  return {
    appUrl: addressWith(serverUrl, { database: name, user: name, password }),
    drop: () => runAsAdmin(serverUrl, [`drop database ${name} with (force)`, `drop role ${name}`]),
  };
}

async function runAsAdmin(url: string, statements: string[]): Promise<void> {
  const client = new pg.Client({ connectionString: url });
  await client.connect();
  try {
    for (const statement of statements) await client.query(statement);
  } finally {
    await client.end();
  }
}

function addressWith(url: string, change: { database: string; user?: string; password?: string }): string {
  const address = new URL(url);
  address.pathname = `/${change.database}`;
  if (change.user) address.username = change.user;
  if (change.password) address.password = change.password;
  return address.toString();
}

/** Every table, in an order that no foreign key stops. The type makes sure that a new one is not forgotten. */
const allTables = Object.keys({
  reports: true,
  blocks: true,
  reactions: true,
  messages: true,
  todo_steps: true,
  todos: true,
  habit_days: true,
  habits: true,
  money_entries: true,
  budgets: true,
  sync_changes: true,
  sync_deletions: true,
  sync_counters: true,
  projects: true,
  group_invites: true,
  group_removals: true,
  group_members: true,
  groups: true,
  categories: true,
  files: true,
  // After the files, because the database puts a file that goes on this list.
  file_removals: true,
  sessions: true,
  users: true,
  owners: true,
  visits: true,
  email_codes: true,
  rate_limits: true,
  task_runs: true,
} satisfies Record<keyof Tables, true>) as (keyof Tables)[];

export async function emptyAllTables(db: Kysely<Tables>): Promise<void> {
  for (const table of allTables) await db.deleteFrom(table).execute();
}
