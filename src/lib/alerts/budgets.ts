import { and, eq } from "drizzle-orm";
import { connection } from "next/server";

import { db } from "@/db";
import {
  budgets,
  type BudgetPeriod,
  type BudgetScope,
  type NewBudget,
} from "@/db/schema";

import { budgetSpend, periodKey, periodStart } from "./spend-window";

export function listBudgets(organizationId: string) {
  return db
    .select()
    .from(budgets)
    .where(eq(budgets.organizationId, organizationId))
    .all();
}

export function getBudget(id: number, organizationId: string) {
  return db
    .select()
    .from(budgets)
    .where(
      and(eq(budgets.id, id), eq(budgets.organizationId, organizationId)),
    )
    .get();
}

export function createBudget(
  organizationId: string,
  input: {
    name: string;
    scope?: BudgetScope;
    scopeValue?: string | null;
    amountUsd: number;
    period?: BudgetPeriod;
    thresholdsJson?: number[];
    enabled?: boolean;
  },
) {
  const now = new Date();
  return db
    .insert(budgets)
    .values({
      organizationId,
      name: input.name,
      scope: input.scope ?? "global",
      scopeValue: input.scopeValue ?? null,
      amountUsd: input.amountUsd,
      period: input.period ?? "monthly",
      thresholdsJson: input.thresholdsJson ?? [50, 80, 100],
      enabled: input.enabled ?? true,
      createdAt: now,
      updatedAt: now,
    } satisfies NewBudget)
    .returning()
    .get();
}

export function updateBudget(
  id: number,
  organizationId: string,
  patch: Partial<{
    name: string;
    scope: BudgetScope;
    scopeValue: string | null;
    amountUsd: number;
    period: BudgetPeriod;
    thresholdsJson: number[];
    enabled: boolean;
  }>,
) {
  const now = new Date();
  db.update(budgets)
    .set({ ...patch, updatedAt: now })
    .where(
      and(eq(budgets.id, id), eq(budgets.organizationId, organizationId)),
    )
    .run();
  return getBudget(id, organizationId);
}

export function deleteBudget(id: number, organizationId: string) {
  db.delete(budgets)
    .where(
      and(eq(budgets.id, id), eq(budgets.organizationId, organizationId)),
    )
    .run();
}

export function budgetStatus(organizationId: string, now?: Date) {
  const at = now ?? new Date();
  return listBudgets(organizationId).map((b) => {
    const spent = budgetSpend(b, at);
    const pct = b.amountUsd > 0 ? (spent / b.amountUsd) * 100 : 0;
    return {
      ...b,
      spentUsd: spent,
      pct,
      periodKey: periodKey(b.period, at),
      periodStart: periodStart(b.period, at).toISOString(),
    };
  });
}

/**
 * Request-time budget status for RSC / Cache Components.
 * `await connection()` before reading "now" so prerender does not hit
 * blocking-prerender-current-time (default-arg `new Date()` is unsafe here).
 */
export async function getBudgetStatus(organizationId: string) {
  await connection();
  return budgetStatus(organizationId, new Date());
}
