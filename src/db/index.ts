import Database from "better-sqlite3";
import { drizzle } from "drizzle-orm/better-sqlite3";
import fs from "node:fs";
import path from "node:path";

import * as schema from "./schema";

function resolveDbPath() {
  const configured = process.env.DATABASE_URL ?? "./data/tokenledger.db";
  if (path.isAbsolute(configured)) return configured;
  // Keep SQLite under ./data so Turbopack does not trace the whole repo.
  return path.join(/*turbopackIgnore: true*/ process.cwd(), configured);
}

type SqliteGlobal = {
  sqlite?: Database.Database;
  db?: ReturnType<typeof drizzle<typeof schema>>;
};

/** Survive Turbopack/HMR so we do not open multiple writers on one SQLite file. */
const globalForDb = globalThis as typeof globalThis & {
  __tokenledgerDb?: SqliteGlobal;
};
const cache = (globalForDb.__tokenledgerDb ??= {});

const dbPath = resolveDbPath();
fs.mkdirSync(path.dirname(dbPath), { recursive: true });

if (!cache.sqlite) {
  const sqlite = new Database(dbPath);
  sqlite.pragma("journal_mode = WAL");
  sqlite.pragma("foreign_keys = ON");
  // Wait for the other process (Next vs CLI) instead of failing fast on lock.
  sqlite.pragma("busy_timeout = 30000");
  cache.sqlite = sqlite;
  cache.db = drizzle(sqlite, { schema });
}

export const db = cache.db!;
/** Raw better-sqlite3 handle (WAL checkpoint, repairs). */
export const sqlite = cache.sqlite!;
export type Db = typeof db;
