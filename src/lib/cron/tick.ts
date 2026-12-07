import { asc, eq } from "drizzle-orm";

import { db, sqlite } from "@/db";
import { organization } from "@/db/auth-schema";
import { runAlertChecks } from "@/lib/alerts/runner";
import type { AlertRunSummary } from "@/lib/alerts/types";
import { withSyncLock } from "@/lib/db/sync-lock";
import { syncAllAnthropicProviders } from "@/lib/providers/anthropic/sync";
import { syncAllDeepSeekProviders } from "@/lib/providers/deepseek/sync";
import { syncAllFalProviders } from "@/lib/providers/fal/sync";
import { syncAllGeminiProviders } from "@/lib/providers/gemini/sync";
import { syncAllJinaProviders } from "@/lib/providers/jina/sync";
import { syncAllOpenAIProviders } from "@/lib/providers/openai/sync";
import { syncAllOpenRouterProviders } from "@/lib/providers/openrouter/sync";
import { syncAllReplicateProviders } from "@/lib/providers/replicate/sync";

const PROVIDER_SYNCS = [
  ["openrouter", syncAllOpenRouterProviders],
  ["openai", syncAllOpenAIProviders],
  ["anthropic", syncAllAnthropicProviders],
  ["gemini", syncAllGeminiProviders],
  ["replicate", syncAllReplicateProviders],
  ["jina", syncAllJinaProviders],
  ["deepseek", syncAllDeepSeekProviders],
  ["fal", syncAllFalProviders],
] as const;

export type CronTickOptions = {
  /** When false, skip alert evaluation (dashboard Sync). Default true. */
  alerts?: boolean;
  /** Limit sync & alerts to a single organization (dashboard Sync or `--org`). */
  organizationId?: string;
};

export type OrgCronTickResult = {
  organizationId: string;
  slug: string;
  ok: boolean;
  sync: Record<string, unknown>;
  alerts: AlertRunSummary | { error: string } | null;
  errors: string[];
};

export type CronTickResult = {
  ok: boolean;
  sync: Record<string, unknown>;
  alerts: unknown | null;
  errors: string[];
  /** Per-organization breakdown (populated in both single-org and all-orgs runs). */
  organizations: OrgCronTickResult[];
};

async function runOrgTick(
  org: { id: string; slug: string },
  runAlerts: boolean,
): Promise<OrgCronTickResult> {
  const errors: string[] = [];
  const sync: Record<string, unknown> = {};

  for (const [name, fn] of PROVIDER_SYNCS) {
    try {
      sync[name] = await fn(org.id);
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      errors.push(`${name}: ${message}`);
      sync[name] = { error: message };
    }
  }

  let alerts: AlertRunSummary | { error: string } | null = null;
  if (runAlerts) {
    try {
      alerts = await runAlertChecks({ organizationId: org.id });
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      errors.push(`alerts: ${message}`);
      alerts = { error: message };
    }
  }

  return {
    organizationId: org.id,
    slug: org.slug,
    ok: errors.length === 0,
    sync,
    alerts,
    errors,
  };
}

function mergeSyncRecords(
  orgResults: OrgCronTickResult[],
): Record<string, unknown> {
  const merged: Record<string, unknown[]> = {};
  for (const [name] of PROVIDER_SYNCS) {
    merged[name] = [];
  }
  for (const r of orgResults) {
    for (const [name] of PROVIDER_SYNCS) {
      const val = r.sync[name];
      if (Array.isArray(val)) {
        merged[name]!.push(...val);
      } else if (val != null) {
        merged[name]!.push({ organizationSlug: r.slug, ...(val as object) });
      }
    }
  }
  return merged;
}

function mergeAlerts(orgResults: OrgCronTickResult[]): AlertRunSummary | null {
  const summaries = orgResults
    .map((r) => r.alerts)
    .filter(
      (a): a is AlertRunSummary =>
        a != null && typeof a === "object" && "checked" in a,
    );
  if (summaries.length === 0) return null;

  return {
    checked: summaries.reduce((s, a) => s + a.checked, 0),
    sent: summaries.reduce((s, a) => s + a.sent, 0),
    skipped: summaries.reduce((s, a) => s + a.skipped, 0),
    failed: summaries.reduce((s, a) => s + a.failed, 0),
    results: summaries.flatMap((a) => a.results),
  };
}

/**
 * Sync every keyed provider connection per organization, then optionally run
 * per-org alert checks.
 * Used by POST /api/cron/sync, POST /api/sync/all, and CLI cron:tick.
 * Holds a cross-process sync lock so CLI and Next do not interleave writers.
 */
export async function runCronTick(
  opts: CronTickOptions = {},
): Promise<CronTickResult> {
  return withSyncLock(async () => {
    const runAlerts = opts.alerts !== false;

    const targetOrgs = opts.organizationId
      ? db
          .select({ id: organization.id, slug: organization.slug })
          .from(organization)
          .where(eq(organization.id, opts.organizationId))
          .all()
      : db
          .select({ id: organization.id, slug: organization.slug })
          .from(organization)
          .orderBy(asc(organization.createdAt))
          .all();

    const organizations: OrgCronTickResult[] = [];
    for (const org of targetOrgs) {
      organizations.push(await runOrgTick(org, runAlerts));
    }

    const errors =
      organizations.length <= 1
        ? (organizations[0]?.errors ?? [])
        : organizations.flatMap((o) =>
            o.errors.map((e) => `[${o.slug}] ${e}`),
          );

    const sync =
      organizations.length === 1
        ? organizations[0]!.sync
        : mergeSyncRecords(organizations);

    const alerts = !runAlerts
      ? null
      : organizations.length === 1
        ? organizations[0]!.alerts
        : mergeAlerts(organizations);

    try {
      sqlite.pragma("wal_checkpoint(PASSIVE)");
    } catch {
      /* best-effort; ignore if another reader holds the WAL */
    }

    return {
      ok: errors.length === 0,
      sync,
      alerts,
      errors,
      organizations,
    };
  });
}
