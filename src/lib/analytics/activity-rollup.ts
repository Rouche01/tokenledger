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
  };
}

function rollupKey(groupBy: ActivityGroupBy, row: ActivityRawRow): string {
  const model = row.model ?? "(rollup)";
  if (groupBy === "model") return `model:${model}`;
  if (groupBy === "model-day") return `model-day:${model}:${row.day}`;
  return `raw:${row.id}`;
}

/**
 * Recent activity as a view-layer rollup.
 * Storage stays granular; grouping never merges at ingest/sync.
 */
export async function getRecentActivity(
  groupBy: ActivityGroupBy = "model-day",
  limit = 40,
  filters: SpendFilters = {},
): Promise<ActivityRollupRow[]> {
  await connection();
  const where = filterClauseHybridForProjectFilter(filters);
  // Fetch a wider raw window so aggregates can collapse endpoints.
  const fetchLimit = groupBy === "raw" ? limit : Math.max(limit * 8, 120);
  const events = db
    .select()
    .from(usageEvents)
    .where(where)
    .orderBy(desc(usageEvents.occurredAt))
    .limit(fetchLimit)
    .all();

  const raw = events.map(toRawRow);

  if (groupBy === "raw") {
    return raw.slice(0, limit).map((row) => ({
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

  return [...map.values()]
    .sort((a, b) => {
      const dayA = a.day ?? a.children[0]?.day ?? "";
      const dayB = b.day ?? b.children[0]?.day ?? "";
      if (dayA !== dayB) return dayB.localeCompare(dayA);
      return b.costUsd - a.costUsd;
    })
    .slice(0, limit);
}
