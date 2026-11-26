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

const dbPath = resolveDbPath();
fs.mkdirSync(path.dirname(dbPath), { recursive: true });

const sqlite = new Database(dbPath);
sqlite.pragma("journal_mode = WAL");
sqlite.pragma("foreign_keys = ON");

export const db = drizzle(sqlite, { schema });
export type Db = typeof db;
