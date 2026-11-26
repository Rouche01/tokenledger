import { eq, isNull, ne, or, type SQL } from "drizzle-orm";

import { usageEvents } from "@/db/schema";

/** Bill-sync rows from provider adapters. Everything else is treated as ingest. */
export const PROVIDER_SYNC_SOURCE = "provider_sync";

/**
 * Hybrid project view mode for a single scope.
 * - ingest: precise call-site / CLI rows (source ≠ provider_sync)
 * - sync_fallback: connection-tagged sync only (no ingest in scope yet)
 */
export type AttributionMode = "ingest" | "sync_fallback";

/**
 * Scope grain (locked for Wedge A):
 * - With a project filter: decide once for that project.
 * - Without: decide per project row when building By project.
 *
 * Rule: project_view(scope) = ingest_if_any else sync_for_scope.
 * Never sum ingest + sync into one project figure.
 */
export function ingestSourceClause(): SQL {
  return or(
    isNull(usageEvents.tagSource),
    ne(usageEvents.tagSource, PROVIDER_SYNC_SOURCE),
  )!;
}

export function syncSourceClause(): SQL {
  return eq(usageEvents.tagSource, PROVIDER_SYNC_SOURCE);
}

export function attributionModeFromHasIngest(
  hasIngest: boolean,
): AttributionMode {
  return hasIngest ? "ingest" : "sync_fallback";
}

export function projectKey(tagProject: string | null | undefined): string {
  return tagProject?.trim() ? tagProject : "(untagged)";
}
