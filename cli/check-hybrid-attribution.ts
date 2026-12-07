/**
 * One-shot sanity check for hybrid project attribution (no Next request).
 * Usage: npx tsx --env-file=.env cli/check-hybrid-attribution.ts
 */
import { and, eq, gte, sql } from "drizzle-orm";

import { db } from "../src/db";
import { usageEvents } from "../src/db/schema";
import {
  ingestSourceClause,
  projectKey,
  syncSourceClause,
} from "../src/lib/analytics/attribution";
import { getDefaultOrganizationId } from "../src/lib/auth/org";

const organizationId = getDefaultOrganizationId();
const from = new Date(
  Date.UTC(new Date().getUTCFullYear(), new Date().getUTCMonth(), 1),
);
const base = and(
  eq(usageEvents.organizationId, organizationId),
  gte(usageEvents.occurredAt, from),
);

const ingest = db
  .select({
    project: usageEvents.tagProject,
    total: sql<number>`coalesce(sum(${usageEvents.costUsd}), 0)`,
    events: sql<number>`count(*)`,
  })
  .from(usageEvents)
  .where(and(base, ingestSourceClause()))
  .groupBy(usageEvents.tagProject)
  .all();

const sync = db
  .select({
    project: usageEvents.tagProject,
    total: sql<number>`coalesce(sum(${usageEvents.costUsd}), 0)`,
    events: sql<number>`count(*)`,
  })
  .from(usageEvents)
  .where(and(base, syncSourceClause()))
  .groupBy(usageEvents.tagProject)
  .all();

const ingestMap = new Map(
  ingest.map((r) => [
    projectKey(r.project),
    { total: Number(r.total), events: Number(r.events) },
  ]),
);
const syncMap = new Map(
  sync.map((r) => [
    projectKey(r.project),
    { total: Number(r.total), events: Number(r.events) },
  ]),
);

const merged = [];
for (const project of new Set([...ingestMap.keys(), ...syncMap.keys()])) {
  const i = ingestMap.get(project);
  if (i && i.events > 0) {
    merged.push({ project, ...i, attribution: "ingest" });
    continue;
  }
  const s = syncMap.get(project);
  if (s && s.events > 0) {
    merged.push({ project, ...s, attribution: "sync_fallback" });
  }
}

merged.sort((a, b) => b.total - a.total);
console.log(
  JSON.stringify(
    {
      mtdFrom: from.toISOString().slice(0, 10),
      ingestProjects: ingest.length,
      syncProjects: sync.length,
      hybrid: merged,
    },
    null,
    2,
  ),
);
