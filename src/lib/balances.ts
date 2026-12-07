import { and, desc, eq, gt, sql } from "drizzle-orm";

import { db } from "@/db";
import {
  balances,
  providers,
  usageEvents,
  type BalanceSource,
} from "@/db/schema";

export type EffectiveBalance = {
  /** Shown wallet amount (API reading or seed − spend since seed). */
  balanceUsd: number | null;
  balanceSource: BalanceSource | null;
  /** Manual seed amount before spend subtraction. */
  balanceSeedUsd: number | null;
  balanceSeedAt: Date | null;
  /** Spend subtracted from a manual seed (0 when API / no seed). */
  spendSinceSeedUsd: number;
  /** When the underlying balance row was recorded. */
  observedAt: Date | null;
};

function resolveProviderOrganizationId(
  providerId: number,
  organizationId?: string,
): string {
  if (organizationId) return organizationId;
  const row = db
    .select({ organizationId: providers.organizationId })
    .from(providers)
    .where(eq(providers.id, providerId))
    .limit(1)
    .get();
  if (!row) {
    throw new Error(`Provider ${providerId} not found`);
  }
  return row.organizationId;
}

function latestBalanceRow(providerId: number, organizationId?: string) {
  const where = organizationId
    ? and(
        eq(balances.providerId, providerId),
        eq(balances.organizationId, organizationId),
      )
    : eq(balances.providerId, providerId);
  return db
    .select()
    .from(balances)
    .where(where)
    .orderBy(desc(balances.observedAt), desc(balances.id))
    .limit(1)
    .get();
}

function spendSince(
  providerId: number,
  after: Date,
  organizationId?: string,
): number {
  const parts = [
    eq(usageEvents.providerId, providerId),
    gt(usageEvents.occurredAt, after),
  ];
  if (organizationId) {
    parts.push(eq(usageEvents.organizationId, organizationId));
  }
  const row = db
    .select({
      total: sql<number>`coalesce(sum(${usageEvents.costUsd}), 0)`,
    })
    .from(usageEvents)
    .where(and(...parts))
    .get();
  return Number(row?.total ?? 0);
}

/** Effective prepaid balance for Overview / Connections / alerts. */
export function getEffectiveBalance(
  providerId: number,
  organizationId?: string,
): EffectiveBalance {
  const bal = latestBalanceRow(providerId, organizationId);
  if (!bal || bal.balanceUsd == null) {
    return {
      balanceUsd: null,
      // Null API stubs are not a live wallet — UI may offer manual seed.
      balanceSource: null,
      balanceSeedUsd: null,
      balanceSeedAt: null,
      spendSinceSeedUsd: 0,
      observedAt: bal?.observedAt ?? null,
    };
  }

  if (bal.source !== "manual") {
    return {
      balanceUsd: bal.balanceUsd,
      balanceSource: "api",
      balanceSeedUsd: null,
      balanceSeedAt: null,
      spendSinceSeedUsd: 0,
      observedAt: bal.observedAt,
    };
  }

  const spent = spendSince(providerId, bal.observedAt, bal.organizationId);
  return {
    balanceUsd: bal.balanceUsd - spent,
    balanceSource: "manual",
    balanceSeedUsd: bal.balanceUsd,
    balanceSeedAt: bal.observedAt,
    spendSinceSeedUsd: spent,
    observedAt: bal.observedAt,
  };
}

/**
 * Record a sync/API balance. Null API writes are skipped when a manual seed
 * is the latest reading so Anthropic/OpenAI sync does not wipe the ledger.
 */
export function recordBalance(
  providerId: number,
  balanceUsd: number | null,
  source: BalanceSource = "api",
  organizationId?: string,
) {
  const orgId = resolveProviderOrganizationId(providerId, organizationId);
  if (source === "api" && balanceUsd == null) {
    const latest = latestBalanceRow(providerId, orgId);
    if (latest?.source === "manual" && latest.balanceUsd != null) {
      return;
    }
  }

  const now = new Date();
  db.insert(balances)
    .values({
      organizationId: orgId,
      providerId,
      balanceUsd,
      balanceRaw: balanceUsd,
      currency: "USD",
      source,
      observedAt: now,
    })
    .run();
}

/** Absolute Console reading → new manual seed at now. */
export function recordManualBalance(
  providerId: number,
  balanceUsd: number,
  organizationId?: string,
) {
  if (!Number.isFinite(balanceUsd) || balanceUsd < 0) {
    throw new Error("balanceUsd must be a non-negative number");
  }
  recordBalance(providerId, balanceUsd, "manual", organizationId);
}

/** After buying credits in Console: new seed = current effective + amount. */
export function recordManualTopUp(
  providerId: number,
  amountUsd: number,
  organizationId?: string,
) {
  if (!Number.isFinite(amountUsd) || amountUsd <= 0) {
    throw new Error("amountUsd must be a positive number");
  }
  const orgId = resolveProviderOrganizationId(providerId, organizationId);
  const current = getEffectiveBalance(providerId, orgId).balanceUsd ?? 0;
  recordManualBalance(providerId, current + amountUsd, orgId);
}
