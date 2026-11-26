import { and, eq } from "drizzle-orm";

import { db } from "@/db";
import {
  balances,
  providers,
  usageEvents,
  type UsageTags,
} from "@/db/schema";
import { hotTagsFrom, mergeTags } from "@/db/tags";
import { decryptSecret } from "@/lib/crypto";

import { fetchActivity, fetchCredits, fetchKeyInfo } from "./client";
import type { OpenRouterActivityItem, OpenRouterKeyData } from "./types";

export const OPENROUTER_SLUG = "openrouter";

function utcDateString(d = new Date()): string {
  return d.toISOString().slice(0, 10);
}

function noonUtc(dateStr: string): Date {
  return new Date(`${dateStr}T12:00:00.000Z`);
}

function activityExternalId(row: OpenRouterActivityItem): string {
  const endpoint = row.endpoint_id ?? "na";
  return `openrouter:activity:${row.date}:${row.model}:${endpoint}`;
}

function keyDailyExternalId(keyLabel: string, date: string): string {
  const label = keyLabel || "default";
  return `openrouter:key-daily:${label}:${date}`;
}

function upsertUsageEvent(row: {
  providerId: number;
  model: string | null;
  costUsd: number;
  occurredAt: Date;
  inputTokens: number | null;
  outputTokens: number | null;
  units: number | null;
  externalId: string;
  tags: UsageTags;
}) {
  const hot = hotTagsFrom(row.tags);
  db.insert(usageEvents)
    .values({
      providerId: row.providerId,
      provider: OPENROUTER_SLUG,
      model: row.model,
      costUsd: row.costUsd,
      occurredAt: row.occurredAt,
      inputTokens: row.inputTokens,
      outputTokens: row.outputTokens,
      unitType: "tokens",
      units: row.units,
      externalId: row.externalId,
      tagsJson: row.tags,
      ...hot,
    })
    .onConflictDoUpdate({
      target: [usageEvents.provider, usageEvents.externalId],
      set: {
        model: row.model,
        costUsd: row.costUsd,
        occurredAt: row.occurredAt,
        inputTokens: row.inputTokens,
        outputTokens: row.outputTokens,
        units: row.units,
        tagsJson: row.tags,
        ...hot,
      },
    })
    .run();
}

export type OpenRouterSyncResult = {
  providerId: number;
  keyLabel: string;
  isManagementKey: boolean;
  balanceUsd: number | null;
  usageDaily: number;
  usageMonthly: number;
  activityRows: number;
  usedKeyDailyFallback: boolean;
  credits:
    | { totalCredits: number; totalUsage: number; remaining: number }
    | null;
};

export async function syncOpenRouterProvider(
  providerId: number,
): Promise<OpenRouterSyncResult> {
  const provider = db
    .select()
    .from(providers)
    .where(eq(providers.id, providerId))
    .get();

  if (!provider || provider.slug !== OPENROUTER_SLUG) {
    throw new Error(`OpenRouter provider ${providerId} not found`);
  }
  if (!provider.encryptedApiKey) {
    throw new Error("OpenRouter provider has no API key");
  }

  const apiKey = decryptSecret(provider.encryptedApiKey);
  const now = new Date();

  try {
    const keyInfo = await fetchKeyInfo(apiKey);
    const activity = await fetchActivity(apiKey);
    const credits = await fetchCredits(apiKey);

    const tags = mergeTags(provider.defaultTagsJson, {
      source: "provider_sync",
    });

    let activityRows = 0;
    let usedKeyDailyFallback = false;

    if (activity && activity.length > 0) {
      for (const row of activity) {
        upsertUsageEvent({
          providerId: provider.id,
          model: row.model,
          costUsd: row.usage ?? 0,
          occurredAt: noonUtc(row.date),
          inputTokens: row.prompt_tokens ?? null,
          outputTokens: row.completion_tokens ?? null,
          units: row.requests ?? null,
          externalId: activityExternalId(row),
          tags,
        });
        activityRows += 1;
      }
    } else {
      usedKeyDailyFallback = true;
      upsertUsageEvent({
        providerId: provider.id,
        model: null,
        costUsd: keyInfo.usage_daily ?? 0,
        occurredAt: noonUtc(utcDateString(now)),
        inputTokens: null,
        outputTokens: null,
        units: null,
        externalId: keyDailyExternalId(provider.keyLabel, utcDateString(now)),
        tags: mergeTags(tags, { feature: "key_daily_rollup" }),
      });
    }

    const balanceUsd = resolveBalanceUsd(keyInfo, credits);
    db.insert(balances)
      .values({
        providerId: provider.id,
        balanceUsd,
        balanceRaw: keyInfo.limit_remaining,
        currency: "USD",
        observedAt: now,
      })
      .run();

    db.update(providers)
      .set({
        lastSyncAt: now,
        lastSyncError: null,
        updatedAt: now,
        keyLabel: provider.keyLabel || keyInfo.label || "",
      })
      .where(eq(providers.id, provider.id))
      .run();

    return {
      providerId: provider.id,
      keyLabel: provider.keyLabel || keyInfo.label || "",
      isManagementKey: Boolean(keyInfo.is_management_key),
      balanceUsd,
      usageDaily: keyInfo.usage_daily,
      usageMonthly: keyInfo.usage_monthly,
      activityRows,
      usedKeyDailyFallback,
      credits: credits
        ? {
            totalCredits: credits.totalCredits,
            totalUsage: credits.totalUsage,
            remaining: credits.totalCredits - credits.totalUsage,
          }
        : null,
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    db.update(providers)
      .set({
        lastSyncError: message,
        updatedAt: now,
      })
      .where(eq(providers.id, provider.id))
      .run();
    throw err;
  }
}

function resolveBalanceUsd(
  keyInfo: OpenRouterKeyData,
  credits: { totalCredits: number; totalUsage: number } | null,
): number | null {
  if (credits) {
    return credits.totalCredits - credits.totalUsage;
  }
  if (keyInfo.limit_remaining != null) {
    return keyInfo.limit_remaining;
  }
  return null;
}

/** Connect or update the primary OpenRouter connection. */
export function upsertOpenRouterConnection(input: {
  encryptedApiKey: string;
  keyLabel?: string;
  defaultTags?: UsageTags;
  displayName?: string;
}) {
  const keyLabel = input.keyLabel ?? "";
  const existing = db
    .select()
    .from(providers)
    .where(
      and(
        eq(providers.slug, OPENROUTER_SLUG),
        keyLabel === ""
          ? eq(providers.keyLabel, "")
          : eq(providers.keyLabel, keyLabel),
      ),
    )
    .get();

  // Prefer empty keyLabel row as the primary connection.
  const primary =
    existing ??
    (keyLabel === ""
      ? db
          .select()
          .from(providers)
          .where(and(eq(providers.slug, OPENROUTER_SLUG), eq(providers.keyLabel, "")))
          .get()
      : undefined);

  const now = new Date();
  if (primary) {
    db.update(providers)
      .set({
        encryptedApiKey: input.encryptedApiKey,
        displayName: input.displayName ?? primary.displayName,
        defaultTagsJson: input.defaultTags ?? primary.defaultTagsJson,
        updatedAt: now,
      })
      .where(eq(providers.id, primary.id))
      .run();
    return db.select().from(providers).where(eq(providers.id, primary.id)).get()!;
  }

  const inserted = db
    .insert(providers)
    .values({
      slug: OPENROUTER_SLUG,
      displayName: input.displayName ?? "OpenRouter",
      encryptedApiKey: input.encryptedApiKey,
      keyLabel,
      defaultTagsJson: input.defaultTags ?? {
        source: "provider_sync",
        project: "jobsync",
      },
    })
    .returning()
    .get();

  return inserted;
}

/** Sync every OpenRouter provider row that has a key. */
export async function syncAllOpenRouterProviders(): Promise<OpenRouterSyncResult[]> {
  const rows = db
    .select()
    .from(providers)
    .where(eq(providers.slug, OPENROUTER_SLUG))
    .all()
    .filter((p) => p.encryptedApiKey);

  const results: OpenRouterSyncResult[] = [];
  for (const row of rows) {
    results.push(await syncOpenRouterProvider(row.id));
  }
  return results;
}

/** Helper for tests / scripts: find primary OpenRouter row. */
export function getPrimaryOpenRouterProvider() {
  return (
    db
      .select()
      .from(providers)
      .where(and(eq(providers.slug, OPENROUTER_SLUG), eq(providers.keyLabel, "")))
      .get() ??
    db.select().from(providers).where(eq(providers.slug, OPENROUTER_SLUG)).get()
  );
}
