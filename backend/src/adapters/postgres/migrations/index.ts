import type { Migration } from "kysely/migration";
import * as foundation from "./0001-foundation.ts";
import * as accounts from "./0002-accounts.ts";
import * as todos from "./0003-todos.ts";
import * as habitsMoney from "./0004-habits-money.ts";
import * as sync from "./0005-sync.ts";
import * as groups from "./0006-groups.ts";
import * as chat from "./0007-chat.ts";

/** Runs in this order. Add new ones at the end, and never change one that has run on the live database. */
export const migrations: Record<string, Migration> = {
  "0001-foundation": foundation,
  "0002-accounts": accounts,
  "0003-todos": todos,
  "0004-habits-money": habitsMoney,
  "0005-sync": sync,
  "0006-groups": groups,
  "0007-chat": chat,
};
