import { isBrokenFile, PhoneFile, rescue, type Sql } from "@life-pulse/shared";
import { File, Paths } from "expo-file-system";
import { deleteDatabaseSync, openDatabaseSync } from "expo-sqlite";

const name = "plans.db";

/** The one file with the plans. It is made when it is not there. Android keeps it out of its backups, and an iPhone takes it along. */
export function openPhoneFile(): PhoneFile {
  const sql = openSql();
  try {
    return new PhoneFile(sql);
  } catch (error) {
    // Without this check, a phone that is only full for a moment would lose what was not sent yet.
    if (!isBrokenFile(error)) {
      sql.close();
      throw error;
    }
    console.warn("The file with the plans is broken, so there is a new one", error);
    const rescued = rescue(sql);
    sql.close();
    deletePhoneFile();
    const file = new PhoneFile(openSql());
    file.takeOver(rescued);
    return file;
  }
}

function openSql(): Sql {
  // A shared connection would also show everything to the developer tools.
  const database = openDatabaseSync(name, { useNewConnection: true });
  return {
    run: (text, ...values) => void database.runSync(text, ...values),
    all: (text, ...values) => database.getAllSync(text, ...values),
    inOneStep: (work) => database.withTransactionSync(work),
    close: () => database.closeSync(),
  };
}

/** Only after it was closed. */
export function deletePhoneFile(): void {
  try {
    deleteDatabaseSync(name);
  } catch (error) {
    // It also throws when there is none.
    if (new File(Paths.document, "SQLite", name).exists) throw error;
  }
}
