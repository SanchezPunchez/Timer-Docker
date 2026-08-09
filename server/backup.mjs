import Database from "better-sqlite3";
import { mkdir } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";

const dataDirectory = resolve(process.env.APP_DATA_DIR ?? "server/data");
const databasePath = resolve(process.env.APP_DATABASE_FILE ?? join(dataDirectory, "timer.sqlite"));
const backupDirectory = resolve(process.env.BACKUP_DIR ?? join(dataDirectory, "backups"));
const timestamp = new Date().toISOString().replaceAll(":", "-").replace(".", "-");
const backupPath = join(backupDirectory, `timer-${timestamp}.sqlite`);

await mkdir(dirname(backupPath), { recursive: true });

const database = new Database(databasePath, { readonly: true, fileMustExist: true });

try {
  await database.backup(backupPath);
  console.log(`SQLite-Backup erstellt: ${backupPath}`);
} finally {
  database.close();
}
