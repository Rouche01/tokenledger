/**
 * Sync all providers + run alert checks (same as POST /api/cron/sync).
 * Safe to schedule via launchd without the Next server running.
 *
 *   npm run cron:tick
 *   ./scripts/cron-tick.sh
 */
import { SyncLockError } from "../src/lib/db/sync-lock";
import { runCronTick } from "../src/lib/cron/tick";

async function main() {
  const result = await runCronTick({ alerts: true });
  console.log(JSON.stringify(result, null, 2));
  if (!result.ok) process.exitCode = 1;
}

main().catch((err) => {
  if (err instanceof SyncLockError) {
    console.error(err.message);
  } else {
    console.error(err);
  }
  process.exitCode = 1;
});
