import { eq } from "drizzle-orm";
import { connection } from "next/server";

import { db } from "@/db";
import {
  budgets,
  type BudgetPeriod,
  type BudgetScope,
  type NewBudget,
} from "@/db/schema";

import { budgetSpend, periodKey, periodStart } from "./spend-window";

export function listBudgets() {
  return db.select().from(budgets).all();
}

export function getBudget(id: number) {
  return db.select().from(budgets).where(eq(budgets.id, id)).get();
}

export function createBudget(input: {
  name: string;
  scope?: BudgetScope;
  scopeValue?: string | null;
  amountUsd: number;
  period?: BudgetPeriod;
  thresholdsJson?: number[];
  enabled?: boolean;
}) {
  const now = new Date();
  return db
    .insert(budgets)
    .values({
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
    .where(eq(budgets.id, id))
    .run();
  return getBudget(id);
}

export function deleteBudget(id: number) {
  db.delete(budgets).where(eq(budgets.id, id)).run();
}

export function budgetStatus(now?: Date) {
  const at = now ?? new Date();
  return listBudgets().map((b) => {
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
export async function getBudgetStatus() {
  await connection();
  return budgetStatus(new Date());
}
