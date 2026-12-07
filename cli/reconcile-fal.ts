/**
 * One-shot Fal ingest ↔ billing reconcile (no sync required if billing rows exist).
 *
 *   npm run reconcile:fal
 *   npm run reconcile:fal -- --org personal
 *   npm run reconcile:fal -- --provider-id 3
 */
import { resolveOrganizationIdBySlug } from "../src/lib/auth/org";
import { reconcileFalIngestCosts } from "../src/lib/providers/fal/reconcile";

function arg(name: string): string | undefined {
  const argv = process.argv.slice(2);
  const eq = argv.find((a) => a.startsWith(`${name}=`));
  if (eq) return eq.slice(name.length + 1);
  const i = argv.indexOf(name);
  if (i === -1) return undefined;
  return argv[i + 1];
}

const rawId = arg("--provider-id");
const providerId =
  rawId != null && rawId.trim() !== "" ? Number(rawId) : undefined;
const orgSlug = arg("--org");

let organizationId: string | undefined;
if (orgSlug) {
  const resolved = resolveOrganizationIdBySlug(orgSlug);
  if (!resolved) {
    console.error(`Unknown organization slug: ${orgSlug}`);
    process.exitCode = 1;
  } else {
    organizationId = resolved;
  }
}

if (providerId != null && (!Number.isFinite(providerId) || providerId <= 0)) {
  console.error("--provider-id must be a positive integer");
  process.exitCode = 1;
} else if (!process.exitCode) {
  const result = reconcileFalIngestCosts({
    ...(providerId != null ? { providerId } : {}),
    ...(organizationId ? { organizationId } : {}),
  });
  console.log(JSON.stringify(result, null, 2));
  console.log(
    result.updated > 0
      ? `Updated ${result.updated} Fal ingest row(s) from billing sync.`
      : "No ingest costs updated (already reconciled, or no matching request ids).",
  );
}
