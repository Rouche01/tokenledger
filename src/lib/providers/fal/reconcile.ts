import { and, eq, gt, or, sql } from "drizzle-orm";

import { db } from "@/db";
import { usageEvents } from "@/db/schema";
import {
  PROVIDER_SYNC_SOURCE,
  excludeSmokeClause,
  ingestSourceClause,
} from "@/lib/analytics/attribution";

import {
  falProviderIdFromSyncExternalId,
  falRequestIdFromIngestExternalId,
  falRequestIdFromSyncExternalId,
} from "./match";

const FAL_SLUG = "fal";

export type ReconcileFalIngestCostsResult = {
  /** Fal provider_sync billing rows considered. */
  syncRows: number;
  /** Sync request ids that matched at least one ingest row. */
  matched: number;
  /** Ingest rows whose costUsd (and optionally units) were written. */
  updated: number;
  /** Sync request ids with no matching ingest. */
  unmatchedSync: number;
  /** Sync rows skipped (no request id / non-billing externalId / bad cost). */
  skippedSync: number;
};

export type ReconcileFalIngestCostsOptions = {
  /** Limit sync side to this Fal connection (recommended after per-key sync). */
  providerId?: number;
};

type BillingCost = {
  costUsd: number;
  units: number | null;
  providerId: number | null;
};

type IngestRow = {
  id: number;
  externalId: string | null;
  costUsd: number;
  units: number | null;
  providerId: number | null;
};

/**
 * Copy Fal billing sync costUsd onto matching middleware/CLI ingest rows
 * by request id. Idempotent — safe after every Fal sync.
 *
 * Match: ingest.externalId (raw request id) ↔ sync fal:{providerId}:billing:{requestId}
 */
export function reconcileFalIngestCosts(
  opts: ReconcileFalIngestCostsOptions = {},
): ReconcileFalIngestCostsResult {
  const syncWhere = and(
    eq(usageEvents.provider, FAL_SLUG),
    eq(usageEvents.tagSource, PROVIDER_SYNC_SOURCE),
    opts.providerId != null
      ? eq(usageEvents.providerId, opts.providerId)
      : undefined,
  );

  const syncRows = db
    .select({
      id: usageEvents.id,
      externalId: usageEvents.externalId,
      costUsd: usageEvents.costUsd,
      units: usageEvents.units,
      providerId: usageEvents.providerId,
    })
    .from(usageEvents)
    .where(syncWhere)
    .all();

  const billingByRequestId = new Map<string, BillingCost>();
  let skippedSync = 0;

  for (const row of syncRows) {
    const requestId = falRequestIdFromSyncExternalId(row.externalId);
    if (!requestId) {
      skippedSync += 1;
      continue;
    }
    const costUsd = Number(row.costUsd);
    if (!Number.isFinite(costUsd)) {
      skippedSync += 1;
      continue;
    }
    if (billingByRequestId.has(requestId)) continue;
    billingByRequestId.set(requestId, {
      costUsd,
      units: row.units != null ? Number(row.units) : null,
      providerId:
        row.providerId ?? falProviderIdFromSyncExternalId(row.externalId),
    });
  }

  const ingestRows = db
    .select({
      id: usageEvents.id,
      externalId: usageEvents.externalId,
      costUsd: usageEvents.costUsd,
      units: usageEvents.units,
      providerId: usageEvents.providerId,
    })
    .from(usageEvents)
    .where(and(eq(usageEvents.provider, FAL_SLUG), ingestSourceClause()))
    .all();

  const ingestByRequestId = new Map<string, IngestRow[]>();
  for (const row of ingestRows) {
    const requestId = falRequestIdFromIngestExternalId(row.externalId);
    if (!requestId) continue;
    const list = ingestByRequestId.get(requestId) ?? [];
    list.push(row);
    ingestByRequestId.set(requestId, list);
  }

  let matched = 0;
  let updated = 0;
  let unmatchedSync = 0;

  for (const [requestId, billing] of billingByRequestId) {
    const candidates = (ingestByRequestId.get(requestId) ?? []).filter(
      (row) => {
        if (
          billing.providerId != null &&
          row.providerId != null &&
          billing.providerId !== row.providerId
        ) {
          return false;
        }
        return true;
      },
    );

    if (candidates.length === 0) {
      unmatchedSync += 1;
      continue;
    }

    matched += 1;

    for (const row of candidates) {
      const nextUnits =
        billing.units != null && Number.isFinite(billing.units)
          ? billing.units
          : row.units;
      const costSame = Number(row.costUsd) === billing.costUsd;
      const unitsSame =
        (row.units == null && nextUnits == null) ||
        Number(row.units) === Number(nextUnits);
      if (costSame && unitsSame) continue;

      db.update(usageEvents)
        .set({
          costUsd: billing.costUsd,
          ...(billing.units != null && Number.isFinite(billing.units)
            ? { units: billing.units }
            : {}),
        })
        .where(eq(usageEvents.id, row.id))
        .run();
      updated += 1;
    }
  }

  return {
    syncRows: syncRows.length,
    matched,
    updated,
    unmatchedSync,
    skippedSync,
  };
}

/**
 * Fal middleware/CLI ingest rows still at $0 with units — pending billing reconcile.
 * Used for a quiet Explore hint; money health still includes sync.
 */
export function countPendingFalIngestBilling(): number {
  const row = db
    .select({
      n: sql<number>`count(*)`,
    })
    .from(usageEvents)
    .where(
      and(
        eq(usageEvents.provider, FAL_SLUG),
        ingestSourceClause(),
        excludeSmokeClause(),
        eq(usageEvents.costUsd, 0),
        or(gt(usageEvents.units, 0), sql`${usageEvents.units} is null`),
      ),
    )
    .get();
  return Number(row?.n ?? 0);
}
