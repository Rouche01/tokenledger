import { desc } from "drizzle-orm";
import { connection } from "next/server";

import { db } from "@/db";
import { usageEvents, type UsageTags } from "@/db/schema";

import {
  filterClauseHybridForProjectFilter,
  type SpendFilters,
} from "./spend";

export type ActivityGroupBy = "model" | "model-day" | "raw";

export type ActivityRawRow = {
  id: number;
  day: string;
  provider: string;
  model: string | null;
  /** Upstream / endpoint label when known (OpenRouter activity). */
  endpoint: string | null;
  project: string | null;
  costUsd: number;
  inputTokens: number | null;
  outputTokens: number | null;
  requests: number | null;
  source: string | null;
  agent: string | null;
  feature: string | null;
  outcome: "ok" | "error";
  errorCode: string | null;
  httpStatus: number | null;
};

export type ActivityRollupRow = {
  key: string;
  model: string;
  day: string | null;
  costUsd: number;
  endpointCount: number;
  inputTokens: number;
  outputTokens: number;
  requests: number;
  children: ActivityRawRow[];
};

export type ActivityPage = {
  rows: ActivityRollupRow[];
  /** Total rollup (or raw) rows after filters / grouping. */
  total: number;
  /** How many rows are currently returned. */
  limit: number;
  pageSize: number;
};

/** Default page sizes for Load more. */
export function activityPageSize(groupBy: ActivityGroupBy): number {
  if (groupBy === "raw") return 25;
  if (groupBy === "model") return 15;
  return 12; // model-day
}

/** Pull endpoint / upstream from tags, else parse OpenRouter external_id. */
export function endpointFromEvent(row: {
  externalId: string | null;
  tagsJson: UsageTags | null;
}): string | null {
  const tags = row.tagsJson ?? {};
  const fromTags =
    tags.upstream?.trim() ||
    tags.endpoint?.trim() ||
    tags.provider_name?.trim();
  if (fromTags) return fromTags;

  const ext = row.externalId?.trim();
  if (!ext) return null;
  // openrouter:{id}:activity:{date}:{model}:{endpoint}
  const parts = ext.split(":");
  if (parts[0] === "openrouter" && parts[2] === "activity" && parts.length >= 6) {
    return parts.slice(5).join(":") || null;
  }
  return null;
}

function toRawRow(e: typeof usageEvents.$inferSelect): ActivityRawRow {
  return {
    id: e.id,
    day: e.occurredAt.toISOString().slice(0, 10),
    provider: e.provider,
    model: e.model,
    endpoint: endpointFromEvent(e),
    project: e.tagProject,
    costUsd: Number(e.costUsd),
    inputTokens: e.inputTokens,
    outputTokens: e.outputTokens,
    requests: e.units != null ? Number(e.units) : null,
    source: e.tagSource,
    agent: e.tagAgent,
    feature: e.tagFeature,
    outcome: e.outcome === "error" ? "error" : "ok",
    errorCode: e.errorCode ?? null,
    httpStatus: e.httpStatus ?? null,
  };
}

function rollupKey(groupBy: ActivityGroupBy, row: ActivityRawRow): string {
  const model = row.model ?? "(rollup)";
  if (groupBy === "model") return `model:${model}`;
  if (groupBy === "model-day") return `model-day:${model}:${row.day}`;
  return `raw:${row.id}`;
}

function sortRollups(rows: ActivityRollupRow[]): ActivityRollupRow[] {
  return [...rows].sort((a, b) => {
    const dayA = a.day ?? a.children[0]?.day ?? "";
    const dayB = b.day ?? b.children[0]?.day ?? "";
    if (dayA !== dayB) return dayB.localeCompare(dayA);
    return b.costUsd - a.costUsd;
  });
}

/**
 * Recent activity as a view-layer rollup.
 * Storage stays granular; grouping never merges at ingest/sync.
 * `limit` is how many grouped rows to return (Load more grows this).
 */
export async function getRecentActivity(
  organizationId: string,
  groupBy: ActivityGroupBy = "model-day",
  limit?: number,
  filters: SpendFilters = {},
): Promise<ActivityPage> {
  await connection();
  const pageSize = activityPageSize(groupBy);
  const take = Math.max(pageSize, limit ?? pageSize);
  // Raw includes outcome=error rows; model / model-day stay money-clean.
  const where = filterClauseHybridForProjectFilter(organizationId, filters, {
    includeErrors: groupBy === "raw",
  });

  // Period-scoped Overview: load matching events so totals stay accurate.
  const events = db
    .select()
    .from(usageEvents)
    .where(where)
    .orderBy(desc(usageEvents.occurredAt))
    .all();

  const raw = events.map(toRawRow);

  if (groupBy === "raw") {
    const total = raw.length;
    const rows = raw.slice(0, take).map((row) => ({
      key: rollupKey("raw", row),
      model: row.model ?? "(rollup)",
      day: row.day,
      costUsd: row.costUsd,
      endpointCount: 1,
      inputTokens: row.inputTokens ?? 0,
      outputTokens: row.outputTokens ?? 0,
      requests: row.requests ?? 0,
      children: [row],
    }));
    return { rows, total, limit: take, pageSize };
  }

  const map = new Map<string, ActivityRollupRow>();
  for (const row of raw) {
    const key = rollupKey(groupBy, row);
    const existing = map.get(key);
    if (!existing) {
      map.set(key, {
        key,
        model: row.model ?? "(rollup)",
        day: groupBy === "model-day" ? row.day : null,
        costUsd: row.costUsd,
        endpointCount: 1,
        inputTokens: row.inputTokens ?? 0,
        outputTokens: row.outputTokens ?? 0,
        requests: row.requests ?? 0,
        children: [row],
      });
      continue;
    }
    existing.costUsd += row.costUsd;
    existing.inputTokens += row.inputTokens ?? 0;
    existing.outputTokens += row.outputTokens ?? 0;
    existing.requests += row.requests ?? 0;
    existing.children.push(row);
    const labeled = existing.children
      .map((c) => c.endpoint)
      .filter((e): e is string => Boolean(e));
    existing.endpointCount =
      labeled.length > 0 ? new Set(labeled).size : existing.children.length;
  }

  const all = sortRollups([...map.values()]);
  return {
    rows: all.slice(0, take),
    total: all.length,
    limit: take,
    pageSize,
  };
}
