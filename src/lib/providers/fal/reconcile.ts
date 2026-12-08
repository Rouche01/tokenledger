import { and, eq, gt, or, sql } from "drizzle-orm";

import { db } from "@/db";
import { usageEvents } from "@/db/schema";
import {
  PROVIDER_SYNC_SOURCE,
  excludeErrorOutcomeClause,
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
  /** Limit reconcile to a single organization (matches never cross orgs either way). */
  organizationId?: string;
};

type BillingCost = {
  organizationId: string;
  costUsd: number;
  units: number | null;
  providerId: number | null;
};

type IngestRow = {
  id: number;
  organizationId: string;
  externalId: string | null;
  costUsd: number;
  units: number | null;
  providerId: number | null;
};

/**
 * Copy Fal billing sync costUsd onto matching middleware/CLI ingest rows
 * by request id within the same organization. Idempotent — safe after every Fal sync.
 *
 * Match: (organizationId, ingest.externalId) ↔ (organizationId, sync fal:{providerId}:billing:{requestId})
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
    opts.organizationId
      ? eq(usageEvents.organizationId, opts.organizationId)
      : undefined,
  );

  const syncRows = db
    .select({
      id: usageEvents.id,
      organizationId: usageEvents.organizationId,
      externalId: usageEvents.externalId,
      costUsd: usageEvents.costUsd,
      units: usageEvents.units,
      providerId: usageEvents.providerId,
    })
    .from(usageEvents)
    .where(syncWhere)
    .all();

  const billingByKey = new Map<string, BillingCost>();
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
    const key = `${row.organizationId}:${requestId}`;
    if (billingByKey.has(key)) continue;
    billingByKey.set(key, {
      organizationId: row.organizationId,
      costUsd,
      units: row.units != null ? Number(row.units) : null,
      providerId:
        row.providerId ?? falProviderIdFromSyncExternalId(row.externalId),
    });
  }

  const ingestWhere = and(
    eq(usageEvents.provider, FAL_SLUG),
    ingestSourceClause(),
    opts.organizationId
      ? eq(usageEvents.organizationId, opts.organizationId)
      : undefined,
  );

  const ingestRows = db
    .select({
      id: usageEvents.id,
      organizationId: usageEvents.organizationId,
      externalId: usageEvents.externalId,
      costUsd: usageEvents.costUsd,
      units: usageEvents.units,
      providerId: usageEvents.providerId,
    })
    .from(usageEvents)
    .where(ingestWhere)
    .all();

  const ingestByKey = new Map<string, IngestRow[]>();
  for (const row of ingestRows) {
    const requestId = falRequestIdFromIngestExternalId(row.externalId);
    if (!requestId) continue;
    const key = `${row.organizationId}:${requestId}`;
    const list = ingestByKey.get(key) ?? [];
    list.push(row);
    ingestByKey.set(key, list);
  }

  let matched = 0;
  let updated = 0;
  let unmatchedSync = 0;

  for (const [key, billing] of billingByKey) {
    const candidates = (ingestByKey.get(key) ?? []).filter((row) => {
      if (row.organizationId !== billing.organizationId) return false;
      if (
        billing.providerId != null &&
        row.providerId != null &&
        billing.providerId !== row.providerId
      ) {
        return false;
      }
      return true;
    });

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
        .where(
          and(
            eq(usageEvents.id, row.id),
            eq(usageEvents.organizationId, billing.organizationId),
          ),
        )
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
export function countPendingFalIngestBilling(organizationId: string): number {
  const row = db
    .select({
      n: sql<number>`count(*)`,
    })
    .from(usageEvents)
    .where(
      and(
        eq(usageEvents.organizationId, organizationId),
        eq(usageEvents.provider, FAL_SLUG),
        ingestSourceClause(),
        excludeSmokeClause(),
        excludeErrorOutcomeClause(),
        eq(usageEvents.costUsd, 0),
        or(gt(usageEvents.units, 0), sql`${usageEvents.units} is null`),
      ),
    )
    .get();
  return Number(row?.n ?? 0);
}
