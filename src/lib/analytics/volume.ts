import { and, desc, inArray, notInArray, or, sql, type SQL } from "drizzle-orm";
import { connection } from "next/server";

import { db } from "@/db";
import { usageEvents } from "@/db/schema";

import { ingestSourceClause, syncSourceClause } from "./attribution";
import {
  filterClause,
  filterClauseHybridForProjectFilter,
  type SpendFilters,
} from "./spend";

export type ModelVolumeRow = {
  provider: string;
  model: string;
  /** Mapped tokens: input+output, or OpenAI-style token quantities in units. */
  tokens: number;
  /** Request / image / embed / search units — not token quantities. */
  requests: number;
  events: number;
};

function startOfUtcMonth(d = new Date()): Date {
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1));
}

const tokenColumnsSql = sql`coalesce(${usageEvents.inputTokens}, 0) + coalesce(${usageEvents.outputTokens}, 0)`;

/** Tokens from explicit columns, else OpenAI cost quantities stored as units. */
export const mappedTokensSql = sql<number>`(
  CASE
    WHEN ${tokenColumnsSql} > 0 THEN ${tokenColumnsSql}
    WHEN ${usageEvents.unitType} = 'tokens' THEN coalesce(${usageEvents.units}, 0)
    ELSE 0
  END
)`;

/**
 * Units as request-like volume.
 * Token-only OpenAI rows (empty token columns, unitType=tokens) do not count.
 * OpenRouter keeps request counts in units alongside token columns.
 */
export const mappedRequestsSql = sql<number>`(
  CASE
    WHEN ${usageEvents.unitType} != 'tokens' THEN coalesce(${usageEvents.units}, 0)
    WHEN ${tokenColumnsSql} > 0 THEN coalesce(${usageEvents.units}, 0)
    ELSE 0
  END
)`;

function scopedFilters(filters: SpendFilters): SpendFilters {
  return {
    ...filters,
    from: filters.from ?? startOfUtcMonth(),
  };
}

/** Providers whose bill-sync rows already carry tokens or request-like units. */
function providersWithSyncVolume(
  organizationId: string,
  filters: SpendFilters,
): string[] {
  const where = and(
    filterClause(organizationId, filters),
    syncSourceClause(),
    sql`(${mappedTokensSql} > 0 OR ${mappedRequestsSql} > 0)`,
  );
  return db
    .selectDistinct({ provider: usageEvents.provider })
    .from(usageEvents)
    .where(where)
    .all()
    .map((r) => r.provider);
}

/**
 * Share-board source rule.
 * Project filter: Explore hybrid (ingest if any, else sync).
 * Unfiltered: per provider, sync volume if present, else ingest.
 */
export function filterClauseVolumeByModel(
  organizationId: string,
  filters: SpendFilters = {},
): SQL | undefined {
  const scoped = scopedFilters(filters);
  if (scoped.project) {
    return filterClauseHybridForProjectFilter(organizationId, scoped);
  }

  const base = filterClause(organizationId, scoped);
  const syncProviders = providersWithSyncVolume(organizationId, scoped);
  const source =
    syncProviders.length === 0
      ? ingestSourceClause()
      : or(
          and(syncSourceClause(), inArray(usageEvents.provider, syncProviders)),
          and(
            ingestSourceClause(),
            notInArray(usageEvents.provider, syncProviders),
          ),
        );

  return base ? and(base, source) : source;
}

/**
 * Volume-by-model for the share snapshot.
 * Does not return costUsd. Groups by provider + model so ids do not collide.
 */
export async function getVolumeByModel(
  organizationId: string,
  filters: SpendFilters = {},
): Promise<ModelVolumeRow[]> {
  await connection();
  const where = filterClauseVolumeByModel(organizationId, filters);
  return db
    .select({
      provider: usageEvents.provider,
      model: usageEvents.model,
      tokens: sql<number>`coalesce(sum(${mappedTokensSql}), 0)`,
      requests: sql<number>`coalesce(sum(${mappedRequestsSql}), 0)`,
      events: sql<number>`count(*)`,
    })
    .from(usageEvents)
    .where(where)
    .groupBy(usageEvents.provider, usageEvents.model)
    .orderBy(desc(sql`sum(${mappedTokensSql})`))
    .all()
    .map((r) => ({
      provider: r.provider,
      model: r.model ?? "(rollup)",
      tokens: Number(r.tokens),
      requests: Number(r.requests),
      events: Number(r.events),
    }));
}
