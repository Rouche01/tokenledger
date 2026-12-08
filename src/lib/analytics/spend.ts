import { and, desc, eq, gte, lt, sql, type SQL } from "drizzle-orm";
import { connection } from "next/server";

import { db } from "@/db";
import { providers, usageEvents } from "@/db/schema";
import { getEffectiveBalance } from "@/lib/balances";

import {
  attributionModeFromHasIngest,
  excludeErrorOutcomeClause,
  excludeSmokeClause,
  ingestSourceClause,
  projectKey,
  syncSourceClause,
  type AttributionMode,
} from "./attribution";

export type SpendFilters = {
  provider?: string;
  project?: string;
  model?: string;
  from?: Date;
  to?: Date;
};

export type ProjectSpendRow = {
  project: string;
  total: number;
  events: number;
  /** How this project total was computed under hybrid attribution. */
  attribution: AttributionMode;
};

function startOfUtcMonth(d = new Date()): Date {
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1));
}

function daysAgoUtc(days: number, d = new Date()): Date {
  const x = new Date(d);
  x.setUTCDate(x.getUTCDate() - days);
  x.setUTCHours(0, 0, 0, 0);
  return x;
}

/** Base filters without hybrid source selection (money-health queries use this). */
function filterClause(
  organizationId: string,
  filters: SpendFilters = {},
  opts: { includeErrors?: boolean } = {},
): SQL | undefined {
  const parts: SQL[] = [
    eq(usageEvents.organizationId, organizationId),
    excludeSmokeClause(),
  ];
  if (!opts.includeErrors) parts.push(excludeErrorOutcomeClause());
  if (filters.provider) parts.push(eq(usageEvents.provider, filters.provider));
  if (filters.project) parts.push(eq(usageEvents.tagProject, filters.project));
  if (filters.model) parts.push(eq(usageEvents.model, filters.model));
  if (filters.from) parts.push(gte(usageEvents.occurredAt, filters.from));
  // Half-open [from, to) when `to` is set (UTC month navigator).
  if (filters.to) parts.push(lt(usageEvents.occurredAt, filters.to));
  return and(...parts);
}

function hasIngestInScope(
  organizationId: string,
  filters: SpendFilters,
): boolean {
  const where = and(filterClause(organizationId, filters), ingestSourceClause());
  const row = db
    .select({ n: sql<number>`count(*)` })
    .from(usageEvents)
    .where(where)
    .get();
  return Number(row?.n ?? 0) > 0;
}

/**
 * When a project filter is active, restrict to ingest or sync for that project
 * (hybrid). Without a project filter, return base filters only — MTD / burn /
 * by-provider stay all-sources for wallet health.
 */
/** Exported for activity rollups that share Explore filters + hybrid rules. */
export function filterClauseHybridForProjectFilter(
  organizationId: string,
  filters: SpendFilters,
  opts: { includeErrors?: boolean } = {},
): SQL | undefined {
  const base = filterClause(organizationId, filters, opts);
  if (!filters.project) return base;
  // hasIngestInScope uses money filters (errors excluded) so hybrid mode stays honest.
  const source = hasIngestInScope(organizationId, filters)
    ? ingestSourceClause()
    : syncSourceClause();
  return base ? and(base, source) : source;
}

/** Attribution mode for the active project filter (Explore hint). */
export async function getProjectFilterAttribution(
  organizationId: string,
  filters: SpendFilters = {},
): Promise<AttributionMode | null> {
  await connection();
  if (!filters.project) return null;
  const scoped = {
    ...filters,
    from: filters.from ?? startOfUtcMonth(),
  };
  return attributionModeFromHasIngest(hasIngestInScope(organizationId, scoped));
}

/**
 * Wallet / money-health metrics. Always all-sources (sync + ingest).
 * Do not compare these 1:1 to Explore → By project under hybrid attribution:
 * project totals prefer ingest and drop sync once ingest exists for that project.
 */
export async function getOverviewMetrics(organizationId: string) {
  await connection();
  const now = new Date();
  const mtdStart = startOfUtcMonth(now);
  const last7 = daysAgoUtc(7, now);

  const mtd = db
    .select({
      total: sql<number>`coalesce(sum(${usageEvents.costUsd}), 0)`,
      events: sql<number>`count(*)`,
    })
    .from(usageEvents)
    .where(
      and(
        eq(usageEvents.organizationId, organizationId),
        gte(usageEvents.occurredAt, mtdStart),
      ),
    )
    .get();

  const week = db
    .select({
      total: sql<number>`coalesce(sum(${usageEvents.costUsd}), 0)`,
    })
    .from(usageEvents)
    .where(
      and(
        eq(usageEvents.organizationId, organizationId),
        gte(usageEvents.occurredAt, last7),
      ),
    )
    .get();

  const dayOfMonth = now.getUTCDate();
  const mtdSpend = Number(mtd?.total ?? 0);
  const weekSpend = Number(week?.total ?? 0);
  const burnPerDay = weekSpend / 7;
  const projectedMonth = burnPerDay * daysInUtcMonth(now);

  return {
    mtdSpend,
    mtdEvents: Number(mtd?.events ?? 0),
    weekSpend,
    burnPerDay,
    projectedMonth,
    dayOfMonth,
  };
}

function daysInUtcMonth(d: Date): number {
  return new Date(
    Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0),
  ).getUTCDate();
}

export async function getSpendByProvider(
  organizationId: string,
  filters: SpendFilters = {},
) {
  await connection();
  const where = filterClauseHybridForProjectFilter(organizationId, {
    ...filters,
    from: filters.from ?? startOfUtcMonth(),
  });
  return db
    .select({
      provider: usageEvents.provider,
      total: sql<number>`coalesce(sum(${usageEvents.costUsd}), 0)`,
      events: sql<number>`count(*)`,
    })
    .from(usageEvents)
    .where(where)
    .groupBy(usageEvents.provider)
    .orderBy(desc(sql`sum(${usageEvents.costUsd})`))
    .all()
    .map((r) => ({
      provider: r.provider,
      total: Number(r.total),
      events: Number(r.events),
    }));
}

/**
 * By project uses hybrid attribution per project scope:
 * ingest rows if that project has any ingest in the window, else sync only.
 */
export async function getSpendByProject(
  organizationId: string,
  filters: SpendFilters = {},
): Promise<ProjectSpendRow[]> {
  await connection();
  const scoped: SpendFilters = {
    ...filters,
    from: filters.from ?? startOfUtcMonth(),
  };
  const base = filterClause(organizationId, scoped);

  const ingestWhere = base
    ? and(base, ingestSourceClause())
    : ingestSourceClause();
  const syncWhere = base ? and(base, syncSourceClause()) : syncSourceClause();

  const ingestRows = db
    .select({
      project: usageEvents.tagProject,
      total: sql<number>`coalesce(sum(${usageEvents.costUsd}), 0)`,
      events: sql<number>`count(*)`,
    })
    .from(usageEvents)
    .where(ingestWhere)
    .groupBy(usageEvents.tagProject)
    .all();

  const syncRows = db
    .select({
      project: usageEvents.tagProject,
      total: sql<number>`coalesce(sum(${usageEvents.costUsd}), 0)`,
      events: sql<number>`count(*)`,
    })
    .from(usageEvents)
    .where(syncWhere)
    .groupBy(usageEvents.tagProject)
    .all();

  const ingestMap = new Map(
    ingestRows.map((r) => [
      projectKey(r.project),
      { total: Number(r.total), events: Number(r.events) },
    ]),
  );
  const syncMap = new Map(
    syncRows.map((r) => [
      projectKey(r.project),
      { total: Number(r.total), events: Number(r.events) },
    ]),
  );

  const keys = new Set([...ingestMap.keys(), ...syncMap.keys()]);
  const merged: ProjectSpendRow[] = [];

  for (const project of keys) {
    const ingest = ingestMap.get(project);
    if (ingest && ingest.events > 0) {
      merged.push({
        project,
        total: ingest.total,
        events: ingest.events,
        attribution: "ingest",
      });
      continue;
    }
    const sync = syncMap.get(project);
    if (sync && sync.events > 0) {
      merged.push({
        project,
        total: sync.total,
        events: sync.events,
        attribution: "sync_fallback",
      });
    }
  }

  return merged.sort((a, b) => b.total - a.total);
}

export async function getSpendByModel(
  organizationId: string,
  filters: SpendFilters = {},
) {
  await connection();
  const where = filterClauseHybridForProjectFilter(organizationId, {
    ...filters,
    from: filters.from ?? startOfUtcMonth(),
  });
  return db
    .select({
      model: usageEvents.model,
      total: sql<number>`coalesce(sum(${usageEvents.costUsd}), 0)`,
      events: sql<number>`count(*)`,
    })
    .from(usageEvents)
    .where(where)
    .groupBy(usageEvents.model)
    .orderBy(desc(sql`sum(${usageEvents.costUsd})`))
    .limit(100)
    .all()
    .map((r) => ({
      model: r.model ?? "(rollup)",
      total: Number(r.total),
      events: Number(r.events),
    }));
}

export async function getDailySpend(
  organizationId: string,
  filters: SpendFilters = {},
  days = 30,
) {
  await connection();

  // Explicit [from, to) range (month navigator) fills every UTC day in range.
  if (filters.from && filters.to) {
    const from = filters.from;
    const to = filters.to;
    const where = filterClauseHybridForProjectFilter(organizationId, {
      ...filters,
      from,
      to,
    });
    const rows = db
      .select({
        day: sql<string>`strftime('%Y-%m-%d', ${usageEvents.occurredAt} / 1000, 'unixepoch')`,
        total: sql<number>`coalesce(sum(${usageEvents.costUsd}), 0)`,
      })
      .from(usageEvents)
      .where(where)
      .groupBy(
        sql`strftime('%Y-%m-%d', ${usageEvents.occurredAt} / 1000, 'unixepoch')`,
      )
      .orderBy(
        sql`strftime('%Y-%m-%d', ${usageEvents.occurredAt} / 1000, 'unixepoch')`,
      )
      .all();

    const map = new Map(rows.map((r) => [r.day, Number(r.total)]));
    const series: { day: string; total: number }[] = [];
    for (
      let t = from.getTime();
      t < to.getTime();
      t += 24 * 60 * 60 * 1000
    ) {
      const key = new Date(t).toISOString().slice(0, 10);
      series.push({ day: key, total: map.get(key) ?? 0 });
    }
    return series;
  }

  const from = filters.from ?? daysAgoUtc(days - 1);
  const where = filterClauseHybridForProjectFilter(organizationId, {
    ...filters,
    from,
  });
  const rows = db
    .select({
      day: sql<string>`strftime('%Y-%m-%d', ${usageEvents.occurredAt} / 1000, 'unixepoch')`,
      total: sql<number>`coalesce(sum(${usageEvents.costUsd}), 0)`,
    })
    .from(usageEvents)
    .where(where)
    .groupBy(
      sql`strftime('%Y-%m-%d', ${usageEvents.occurredAt} / 1000, 'unixepoch')`,
    )
    .orderBy(
      sql`strftime('%Y-%m-%d', ${usageEvents.occurredAt} / 1000, 'unixepoch')`,
    )
    .all();

  const map = new Map(rows.map((r) => [r.day, Number(r.total)]));
  const series: { day: string; total: number }[] = [];
  for (let i = 0; i < days; i++) {
    const d = daysAgoUtc(days - 1 - i);
    const key = d.toISOString().slice(0, 10);
    series.push({ day: key, total: map.get(key) ?? 0 });
  }
  return series;
}

export async function getLatestBalances(organizationId: string) {
  await connection();
  const providerRows = db
    .select()
    .from(providers)
    .where(eq(providers.organizationId, organizationId))
    .all();
  return providerRows.map((p) => {
    const effective = getEffectiveBalance(p.id, organizationId);
    return {
      providerId: p.id,
      slug: p.slug,
      displayName: p.displayName,
      keyLabel: p.keyLabel,
      hasKey: Boolean(p.encryptedApiKey),
      lastSyncAt: p.lastSyncAt,
      lastSyncError: p.lastSyncError,
      lastSyncMeta: p.lastSyncMetaJson ?? null,
      defaultProject: p.defaultTagsJson?.project ?? p.keyLabel ?? "jobsync",
      balanceUsd: effective.balanceUsd,
      balanceSource: effective.balanceSource,
      balanceSeedUsd: effective.balanceSeedUsd,
      balanceSeedAt: effective.balanceSeedAt,
      spendSinceSeedUsd: effective.spendSinceSeedUsd,
      observedAt: effective.observedAt,
    };
  });
}

export async function getFilterOptions(organizationId: string) {
  await connection();
  const orgWhere = eq(usageEvents.organizationId, organizationId);
  const providerList = db
    .selectDistinct({ provider: usageEvents.provider })
    .from(usageEvents)
    .where(orgWhere)
    .all()
    .map((r) => r.provider);
  const projectList = db
    .selectDistinct({ project: usageEvents.tagProject })
    .from(usageEvents)
    .where(orgWhere)
    .all()
    .map((r) => r.project)
    .filter((p): p is string => Boolean(p));
  const modelList = db
    .selectDistinct({ model: usageEvents.model })
    .from(usageEvents)
    .where(orgWhere)
    .all()
    .map((r) => r.model)
    .filter((m): m is string => Boolean(m));
  return { providers: providerList, projects: projectList, models: modelList };
}

export async function getRecentEvents(
  organizationId: string,
  limit = 25,
  filters: SpendFilters = {},
) {
  await connection();
  const where = filterClauseHybridForProjectFilter(organizationId, filters);
  return db
    .select()
    .from(usageEvents)
    .where(where)
    .orderBy(desc(usageEvents.occurredAt))
    .limit(limit)
    .all();
}
