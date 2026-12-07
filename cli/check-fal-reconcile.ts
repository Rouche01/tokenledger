/**
 * Fixture check for Fal request-id match + reconcile (uses local SQLite).
 *
 *   npx tsx --env-file=.env cli/check-fal-reconcile.ts
 */
import { and, eq, like } from "drizzle-orm";

import { db } from "../src/db";
import { usageEvents } from "../src/db/schema";
import { getDefaultOrganizationId } from "../src/lib/auth/org";
import {
  falBillingExternalId,
  falRequestIdFromIngestExternalId,
  falRequestIdFromSyncExternalId,
  falRequestIdsMatch,
} from "../src/lib/providers/fal/match";
import { reconcileFalIngestCosts } from "../src/lib/providers/fal/reconcile";

const FIXTURE = "tl-fal-reconcile-fixture";
const REQUEST_ID = `${FIXTURE}-req-1`;

function cleanup() {
  db.delete(usageEvents)
    .where(
      and(
        eq(usageEvents.provider, "fal"),
        like(usageEvents.externalId, `${FIXTURE}%`),
      ),
    )
    .run();
  // Prefixed sync ids also contain the fixture token after "billing:"
  db.delete(usageEvents)
    .where(
      and(
        eq(usageEvents.provider, "fal"),
        like(usageEvents.externalId, `fal:%:billing:${FIXTURE}%`),
      ),
    )
    .run();
}

cleanup();

if (falRequestIdFromSyncExternalId("fal:9:billing:abc") !== "abc") {
  console.error("sync externalId parse failed");
  process.exit(1);
}
if (falRequestIdFromIngestExternalId(REQUEST_ID) !== REQUEST_ID) {
  console.error("ingest externalId parse failed");
  process.exit(1);
}
if (!falRequestIdsMatch(REQUEST_ID, falBillingExternalId(9, REQUEST_ID))) {
  console.error("request id match failed");
  process.exit(1);
}

const now = new Date();
const syncExternalId = falBillingExternalId(9, REQUEST_ID);
const organizationId = getDefaultOrganizationId();

// providerId null — avoid FK to real connections; match still uses request id.
db.insert(usageEvents)
  .values({
    organizationId,
    provider: "fal",
    model: "fal-ai/nano-banana/edit",
    costUsd: 0.0398,
    occurredAt: now,
    unitType: "image",
    units: 1,
    externalId: syncExternalId,
    tagsJson: { source: "provider_sync", project: "stylens" },
    tagSource: "provider_sync",
    tagProject: "stylens",
  })
  .run();

db.insert(usageEvents)
  .values({
    organizationId,
    provider: "fal",
    model: "fal-ai/nano-banana/edit",
    costUsd: 0,
    occurredAt: now,
    unitType: "image",
    units: 1,
    externalId: REQUEST_ID,
    tagsJson: {
      source: "middleware",
      project: "stylens",
      agent: "fal",
      feature: "edit",
    },
    tagSource: "middleware",
    tagProject: "stylens",
    tagAgent: "fal",
    tagFeature: "edit",
  })
  .run();

const first = reconcileFalIngestCosts({ organizationId });
const ingest = db
  .select()
  .from(usageEvents)
  .where(
    and(
      eq(usageEvents.organizationId, organizationId),
      eq(usageEvents.provider, "fal"),
      eq(usageEvents.externalId, REQUEST_ID),
    ),
  )
  .get();

if (!ingest || Number(ingest.costUsd) !== 0.0398) {
  cleanup();
  console.error("expected ingest costUsd=0.0398 after reconcile", first, ingest);
  process.exit(1);
}

const second = reconcileFalIngestCosts({ organizationId });
if (second.updated !== 0) {
  cleanup();
  console.error("expected second reconcile to be idempotent (updated=0)", second);
  process.exit(1);
}

cleanup();

console.log(
  JSON.stringify(
    {
      ok: true,
      first,
      second,
      note: "After real Fal sync, stylens Explore project totals use reconciled middleware costs (not ingest+sync).",
    },
    null,
    2,
  ),
);
