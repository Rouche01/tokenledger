/**
 * One-shot Fal ingest ↔ billing reconcile (no sync required if billing rows exist).
 *
 *   npm run reconcile:fal
 *   npm run reconcile:fal -- --provider-id 3
 */
import { reconcileFalIngestCosts } from "../src/lib/providers/fal/reconcile";

function arg(name: string): string | undefined {
  const i = process.argv.indexOf(name);
  if (i === -1) return undefined;
  return process.argv[i + 1];
}

const rawId = arg("--provider-id");
const providerId =
  rawId != null && rawId.trim() !== "" ? Number(rawId) : undefined;

if (providerId != null && (!Number.isFinite(providerId) || providerId <= 0)) {
  console.error("--provider-id must be a positive integer");
  process.exitCode = 1;
} else {
  const result = reconcileFalIngestCosts(
    providerId != null ? { providerId } : {},
  );
  console.log(JSON.stringify(result, null, 2));
  console.log(
    result.updated > 0
      ? `Updated ${result.updated} Fal ingest row(s) from billing sync.`
      : "No ingest costs updated (already reconciled, or no matching request ids).",
  );
}
