import { and, desc, eq, gt, sql } from "drizzle-orm";

import { db } from "@/db";
import {
  balances,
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

function latestBalanceRow(providerId: number) {
  return db
    .select()
    .from(balances)
    .where(eq(balances.providerId, providerId))
    .orderBy(desc(balances.observedAt), desc(balances.id))
    .limit(1)
    .get();
}

function spendSince(providerId: number, after: Date): number {
  const row = db
    .select({
      total: sql<number>`coalesce(sum(${usageEvents.costUsd}), 0)`,
    })
    .from(usageEvents)
    .where(
      and(
        eq(usageEvents.providerId, providerId),
        gt(usageEvents.occurredAt, after),
      ),
    )
    .get();
  return Number(row?.total ?? 0);
}

/** Effective prepaid balance for Overview / Connections / alerts. */
export function getEffectiveBalance(providerId: number): EffectiveBalance {
  const bal = latestBalanceRow(providerId);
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

  const spent = spendSince(providerId, bal.observedAt);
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
) {
  if (source === "api" && balanceUsd == null) {
    const latest = latestBalanceRow(providerId);
    if (latest?.source === "manual" && latest.balanceUsd != null) {
      return;
    }
  }

  const now = new Date();
  db.insert(balances)
    .values({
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
export function recordManualBalance(providerId: number, balanceUsd: number) {
  if (!Number.isFinite(balanceUsd) || balanceUsd < 0) {
    throw new Error("balanceUsd must be a non-negative number");
  }
  recordBalance(providerId, balanceUsd, "manual");
}

/** After buying credits in Console: new seed = current effective + amount. */
export function recordManualTopUp(providerId: number, amountUsd: number) {
  if (!Number.isFinite(amountUsd) || amountUsd <= 0) {
    throw new Error("amountUsd must be a positive number");
  }
  const current = getEffectiveBalance(providerId).balanceUsd ?? 0;
  recordManualBalance(providerId, current + amountUsd);
}
