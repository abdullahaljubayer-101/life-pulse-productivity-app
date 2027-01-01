import { DatabaseSync } from "node:sqlite";
import type { Sql } from "@life-pulse/shared";

/** The database of a phone, made with the one that Node has. Both are SQLite, so the file is the same. */
export function phoneSql(path: string): Sql & { isOff: boolean } {
  const database = new DatabaseSync(path);
  const sql = {
    /** A phone without power writes nothing any more. */
    isOff: false,
    run(text: string, ...values: (string | number | null)[]) {
      if (sql.isOff) throw new Error("The phone is off");
      database.prepare(text).run(...values);
    },
    all: <Row>(text: string, ...values: (string | number | null)[]) => database.prepare(text).all(...values) as Row[],
    inOneStep(work: () => void) {
      database.exec("begin");
      try {
        work();
        database.exec("commit");
      } catch (error) {
        database.exec("rollback");
        throw error;
      }
    },
    close: () => database.close(),
  };
  return sql;
}
