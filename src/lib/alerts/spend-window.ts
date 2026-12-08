import { and, eq, gte, lt, sql } from "drizzle-orm";

import { db } from "@/db";
import {
  usageEvents,
  type Budget,
  type BudgetPeriod,
  type BudgetScope,
} from "@/db/schema";
import {
  excludeErrorOutcomeClause,
  excludeSmokeClause,
} from "@/lib/analytics/attribution";

export function periodStart(period: BudgetPeriod, now = new Date()): Date {
  if (period === "daily") {
    return new Date(
      Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()),
    );
  }
  if (period === "weekly") {
    const d = new Date(
      Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()),
    );
    const dow = d.getUTCDay(); // 0 Sun
    const daysFromMon = (dow + 6) % 7;
    d.setUTCDate(d.getUTCDate() - daysFromMon);
    return d;
  }
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
}

export function periodKey(period: BudgetPeriod, now = new Date()): string {
  if (period === "daily") return now.toISOString().slice(0, 10);
  if (period === "weekly") {
    const start = periodStart("weekly", now);
    return `${start.toISOString().slice(0, 10)}`;
  }
  return `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, "0")}`;
}

function scopeFilters(scope: BudgetScope, scopeValue: string | null) {
  if (scope === "global") return undefined;
  if (scope === "provider") {
    if (!scopeValue) return sql`1 = 0`;
    return eq(usageEvents.provider, scopeValue);
  }
  // tag: "project=jobsync" or "key=value"
  if (!scopeValue || !scopeValue.includes("=")) return sql`1 = 0`;
  const [key, ...rest] = scopeValue.split("=");
  const value = rest.join("=");
  if (key === "project") return eq(usageEvents.tagProject, value);
  if (key === "source") return eq(usageEvents.tagSource, value);
  if (key === "agent") return eq(usageEvents.tagAgent, value);
  if (key === "feature") return eq(usageEvents.tagFeature, value);
  if (key === "team") return eq(usageEvents.tagTeam, value);
  if (key === "customer") return eq(usageEvents.tagCustomer, value);
  return sql`1 = 0`;
}

export function sumSpendUsd(input: {
  organizationId: string;
  from: Date;
  to?: Date;
  scope?: BudgetScope;
  scopeValue?: string | null;
}): number {
  const parts = [
    eq(usageEvents.organizationId, input.organizationId),
    excludeSmokeClause(),
    excludeErrorOutcomeClause(),
    gte(usageEvents.occurredAt, input.from),
  ];
  if (input.to) parts.push(lt(usageEvents.occurredAt, input.to));
  const scope = scopeFilters(
    input.scope ?? "global",
    input.scopeValue ?? null,
  );
  if (scope) parts.push(scope);

  const row = db
    .select({
      total: sql<number>`coalesce(sum(${usageEvents.costUsd}), 0)`,
    })
    .from(usageEvents)
    .where(and(...parts))
    .get();

  return Number(row?.total ?? 0);
}

export function budgetSpend(budget: Budget, now = new Date()): number {
  return sumSpendUsd({
    organizationId: budget.organizationId,
    from: periodStart(budget.period, now),
    scope: budget.scope,
    scopeValue: budget.scopeValue,
  });
}

/** Average daily spend over the last `days` full UTC days (excluding today). */
export function avgDailySpend(
  organizationId: string,
  days = 7,
  now = new Date(),
): number {
  const today = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()),
  );
  const from = new Date(today);
  from.setUTCDate(from.getUTCDate() - days);
  const total = sumSpendUsd({ organizationId, from, to: today });
  return total / days;
}

export function todaySpend(organizationId: string, now = new Date()): number {
  return sumSpendUsd({ organizationId, from: periodStart("daily", now) });
}
