/**
 * Rebuild SQLite indexes after integrity issues (e.g. concurrent writers).
 *
 *   Stop npm run dev first when possible, then:
 *   npm run db:repair
 */
import { sqlite } from "../src/db";

const before = sqlite.pragma("integrity_check", { simple: true });
console.log("integrity_check (before):", before);

sqlite.exec("REINDEX");
sqlite.pragma("wal_checkpoint(TRUNCATE)");

const after = sqlite.pragma("integrity_check", { simple: true });
console.log("integrity_check (after):", after);
if (after !== "ok") process.exitCode = 1;
