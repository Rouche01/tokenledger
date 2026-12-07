import { sqlite } from "@/db";
import { runAlertChecks } from "@/lib/alerts/runner";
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
};

export type CronTickResult = {
  ok: boolean;
  sync: Record<string, unknown>;
  alerts: unknown | null;
  errors: string[];
};

/**
 * Sync every keyed provider connection, then optionally run alert checks.
 * Used by POST /api/cron/sync, POST /api/sync/all, and CLI cron:tick.
 * Holds a cross-process sync lock so CLI and Next do not interleave writers.
 * Org-aware iteration is deferred until organizationId exists on providers.
 */
export async function runCronTick(
  opts: CronTickOptions = {},
): Promise<CronTickResult> {
  return withSyncLock(async () => {
    const runAlerts = opts.alerts !== false;
    const errors: string[] = [];
    const sync: Record<string, unknown> = {};

    for (const [name, fn] of PROVIDER_SYNCS) {
      try {
        sync[name] = await fn();
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        errors.push(`${name}: ${message}`);
        sync[name] = { error: message };
      }
    }

    let alerts: unknown | null = null;
    if (runAlerts) {
      try {
        alerts = await runAlertChecks();
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        errors.push(`alerts: ${message}`);
        alerts = { error: message };
      }
    }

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
    };
  });
}
