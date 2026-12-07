/**
 * Sync all providers + run alert checks (same as POST /api/cron/sync).
 * Iterates every organization by default, or pass `--org <slug>` for one org.
 * Safe to schedule via launchd without the Next server running.
 *
 *   npm run cron:tick
 *   npm run cron:tick -- --org personal
 *   ./scripts/cron-tick.sh
 */
import { resolveOrganizationIdBySlug } from "../src/lib/auth/org";
import { SyncLockError } from "../src/lib/db/sync-lock";
import { runCronTick } from "../src/lib/cron/tick";

function arg(name: string): string | undefined {
  const argv = process.argv.slice(2);
  const eq = argv.find((a) => a.startsWith(`${name}=`));
  if (eq) return eq.slice(name.length + 1);
  const i = argv.indexOf(name);
  if (i >= 0 && argv[i + 1] && !argv[i + 1]!.startsWith("--")) {
    return argv[i + 1];
  }
  return undefined;
}

async function main() {
  const orgSlug = arg("--org");
  let organizationId: string | undefined;
  if (orgSlug) {
    const resolved = resolveOrganizationIdBySlug(orgSlug);
    if (!resolved) {
      console.error(`Unknown organization slug: ${orgSlug}`);
      process.exitCode = 1;
      return;
    }
    organizationId = resolved;
  }

  const result = await runCronTick({ alerts: true, organizationId });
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
