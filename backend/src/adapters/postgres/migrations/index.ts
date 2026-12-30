import type { Migration } from "kysely/migration";
import * as foundation from "./0001-foundation.ts";

/** Runs in this order. Add new ones at the end, and never change one that has run on the live database. */
export const migrations: Record<string, Migration> = {
  "0001-foundation": foundation,
};
