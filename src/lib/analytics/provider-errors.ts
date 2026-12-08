import { and, desc, eq, gte, sql } from "drizzle-orm";

import { db } from "@/db";
import { usageEvents } from "@/db/schema";

import { excludeSmokeClause } from "./attribution";

export const DEFAULT_PROVIDER_ERROR_WINDOW_HOURS = 24;
export const DEFAULT_PROVIDER_ERROR_MIN_COUNT = 3;

export type RecurringProviderError = {
  provider: string;
  model: string | null;
  errorCode: string | null;
  /** Most common httpStatus in the cluster, if any. */
  httpStatus: number | null;
  count: number;
  lastOccurredAt: Date;
};

export type ListRecurringProviderErrorsOpts = {
  windowHours?: number;
  minCount?: number;
  now?: Date;
};

function normalizeWindowHours(value: number | undefined): number {
  if (value == null || !Number.isFinite(value) || value <= 0) {
    return DEFAULT_PROVIDER_ERROR_WINDOW_HOURS;
  }
  return Math.min(Math.floor(value), 24 * 30);
}

function normalizeMinCount(value: number | undefined): number {
  if (value == null || !Number.isFinite(value) || value < 1) {
    return DEFAULT_PROVIDER_ERROR_MIN_COUNT;
  }
  return Math.floor(value);
}

/**
 * Clusters of failed provider calls (outcome=error) in a trailing window.
 * Group key: provider + model + errorCode (null errorCode → "_").
 * Shared by Overview issue strip and provider_error alert evaluation.
 */
export function listRecurringProviderErrors(
  organizationId: string,
  opts: ListRecurringProviderErrorsOpts = {},
): RecurringProviderError[] {
  const now = opts.now ?? new Date();
  const windowHours = normalizeWindowHours(opts.windowHours);
  const minCount = normalizeMinCount(opts.minCount);
  const since = new Date(now.getTime() - windowHours * 60 * 60 * 1000);

  const rows = db
    .select({
      provider: usageEvents.provider,
      model: usageEvents.model,
      errorCode: usageEvents.errorCode,
      httpStatus: sql<number | null>`max(${usageEvents.httpStatus})`,
      count: sql<number>`count(*)`,
      lastOccurredAt: sql<number>`max(${usageEvents.occurredAt})`,
    })
    .from(usageEvents)
    .where(
      and(
        eq(usageEvents.organizationId, organizationId),
        eq(usageEvents.outcome, "error"),
        excludeSmokeClause(),
        gte(usageEvents.occurredAt, since),
      ),
    )
    .groupBy(usageEvents.provider, usageEvents.model, usageEvents.errorCode)
    .having(sql`count(*) >= ${minCount}`)
    .orderBy(desc(sql`count(*)`), desc(sql`max(${usageEvents.occurredAt})`))
    .all();

  return rows.map((row) => {
    const lastMs = Number(row.lastOccurredAt);
    return {
      provider: row.provider,
      model: row.model,
      errorCode: row.errorCode ?? null,
      httpStatus:
        row.httpStatus != null && Number.isFinite(Number(row.httpStatus))
          ? Math.trunc(Number(row.httpStatus))
          : null,
      count: Number(row.count ?? 0),
      lastOccurredAt: new Date(
        Number.isFinite(lastMs) ? lastMs : now.getTime(),
      ),
    };
  });
}

/** Stable key for fingerprints / UI identity (null errorCode → "_"). */
export function providerErrorClusterKey(
  cluster: Pick<RecurringProviderError, "provider" | "model" | "errorCode">,
): string {
  const model = cluster.model?.trim() || "_";
  const errorCode = cluster.errorCode?.trim() || "_";
  return `${cluster.provider}:${model}:${errorCode}`;
}
