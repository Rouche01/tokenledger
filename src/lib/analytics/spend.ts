import { and, desc, eq, gte, lte, sql } from "drizzle-orm";
import { connection } from "next/server";

import { db } from "@/db";
import { balances, providers, usageEvents } from "@/db/schema";

export type SpendFilters = {
  provider?: string;
  project?: string;
  model?: string;
  from?: Date;
  to?: Date;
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

function filterClause(filters: SpendFilters = {}) {
  const parts = [];
  if (filters.provider) parts.push(eq(usageEvents.provider, filters.provider));
  if (filters.project) parts.push(eq(usageEvents.tagProject, filters.project));
  if (filters.model) parts.push(eq(usageEvents.model, filters.model));
  if (filters.from) parts.push(gte(usageEvents.occurredAt, filters.from));
  if (filters.to) parts.push(lte(usageEvents.occurredAt, filters.to));
  return parts.length ? and(...parts) : undefined;
}

export async function getOverviewMetrics() {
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
    .where(gte(usageEvents.occurredAt, mtdStart))
    .get();

  const week = db
    .select({
      total: sql<number>`coalesce(sum(${usageEvents.costUsd}), 0)`,
    })
    .from(usageEvents)
    .where(gte(usageEvents.occurredAt, last7))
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
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
}

export async function getSpendByProvider(filters: SpendFilters = {}) {
  await connection();
  const where = filterClause({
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

export async function getSpendByProject(filters: SpendFilters = {}) {
  await connection();
  const where = filterClause({
    ...filters,
    from: filters.from ?? startOfUtcMonth(),
  });
  return db
    .select({
      project: usageEvents.tagProject,
      total: sql<number>`coalesce(sum(${usageEvents.costUsd}), 0)`,
      events: sql<number>`count(*)`,
    })
    .from(usageEvents)
    .where(where)
    .groupBy(usageEvents.tagProject)
    .orderBy(desc(sql`sum(${usageEvents.costUsd})`))
    .all()
    .map((r) => ({
      project: r.project ?? "(untagged)",
      total: Number(r.total),
      events: Number(r.events),
    }));
}

export async function getSpendByModel(filters: SpendFilters = {}) {
  await connection();
  const where = filterClause({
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
    .limit(20)
    .all()
    .map((r) => ({
      model: r.model ?? "(rollup)",
      total: Number(r.total),
      events: Number(r.events),
    }));
}

export async function getDailySpend(filters: SpendFilters = {}, days = 30) {
  await connection();
  const from = filters.from ?? daysAgoUtc(days - 1);
  const where = filterClause({ ...filters, from });
  const rows = db
    .select({
      day: sql<string>`strftime('%Y-%m-%d', ${usageEvents.occurredAt} / 1000, 'unixepoch')`,
      total: sql<number>`coalesce(sum(${usageEvents.costUsd}), 0)`,
    })
    .from(usageEvents)
    .where(where)
    .groupBy(sql`strftime('%Y-%m-%d', ${usageEvents.occurredAt} / 1000, 'unixepoch')`)
    .orderBy(sql`strftime('%Y-%m-%d', ${usageEvents.occurredAt} / 1000, 'unixepoch')`)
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

export async function getLatestBalances() {
  await connection();
  const providerRows = db.select().from(providers).all();
  return providerRows.map((p) => {
    const bal = db
      .select()
      .from(balances)
      .where(eq(balances.providerId, p.id))
      .orderBy(desc(balances.observedAt))
      .limit(1)
      .get();
    return {
      providerId: p.id,
      slug: p.slug,
      displayName: p.displayName,
      keyLabel: p.keyLabel,
      hasKey: Boolean(p.encryptedApiKey),
      lastSyncAt: p.lastSyncAt,
      lastSyncError: p.lastSyncError,
      lastSyncMeta: p.lastSyncMetaJson ?? null,
      defaultProject:
        p.defaultTagsJson?.project ?? p.keyLabel ?? "jobsync",
      balanceUsd: bal?.balanceUsd ?? null,
      observedAt: bal?.observedAt ?? null,
    };
  });
}

export async function getFilterOptions() {
  await connection();
  const providerList = db
    .selectDistinct({ provider: usageEvents.provider })
    .from(usageEvents)
    .all()
    .map((r) => r.provider);
  const projectList = db
    .selectDistinct({ project: usageEvents.tagProject })
    .from(usageEvents)
    .all()
    .map((r) => r.project)
    .filter((p): p is string => Boolean(p));
  const modelList = db
    .selectDistinct({ model: usageEvents.model })
    .from(usageEvents)
    .all()
    .map((r) => r.model)
    .filter((m): m is string => Boolean(m));
  return { providers: providerList, projects: projectList, models: modelList };
}

export async function getRecentEvents(limit = 25, filters: SpendFilters = {}) {
  await connection();
  const where = filterClause(filters);
  return db
    .select()
    .from(usageEvents)
    .where(where)
    .orderBy(desc(usageEvents.occurredAt))
    .limit(limit)
    .all();
}
