import { connection } from "next/server";
import { desc, sql } from "drizzle-orm";

import { db } from "@/db";
import { usageEvents } from "@/db/schema";

import {
  filterClauseHybridForProjectFilter,
  type SpendFilters,
} from "./spend";

export type ModelVolumeRow = {
  model: string;
  /** Sum of inputTokens + outputTokens (nulls as 0). */
  tokens: number;
  /** Sum of units (nulls as 0) — requests / images / etc. */
  requests: number;
  events: number;
};

function startOfUtcMonth(d = new Date()): Date {
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1));
}

/**
 * Volume-by-model for privacy-safe share boards.
 * Does not return costUsd. Same hybrid filters as Explore spend.
 */
export async function getVolumeByModel(
  organizationId: string,
  filters: SpendFilters = {},
): Promise<ModelVolumeRow[]> {
  await connection();
  const where = filterClauseHybridForProjectFilter(organizationId, {
    ...filters,
    from: filters.from ?? startOfUtcMonth(),
  });
  return db
    .select({
      model: usageEvents.model,
      tokens: sql<number>`coalesce(sum(coalesce(${usageEvents.inputTokens}, 0) + coalesce(${usageEvents.outputTokens}, 0)), 0)`,
      requests: sql<number>`coalesce(sum(coalesce(${usageEvents.units}, 0)), 0)`,
      events: sql<number>`count(*)`,
    })
    .from(usageEvents)
    .where(where)
    .groupBy(usageEvents.model)
    .orderBy(
      desc(
        sql`sum(coalesce(${usageEvents.inputTokens}, 0) + coalesce(${usageEvents.outputTokens}, 0))`,
      ),
    )
    .limit(100)
    .all()
    .map((r) => ({
      model: r.model ?? "(rollup)",
      tokens: Number(r.tokens),
      requests: Number(r.requests),
      events: Number(r.events),
    }));
}
