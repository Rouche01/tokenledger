import { and, eq, ne } from "drizzle-orm";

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

/**
 * Parse OpenRouter activity dates (`YYYY-MM-DD` or `YYYY-MM-DD HH:MM:SS`)
 * to noon UTC; returns null if invalid.
 */
function noonUtc(dateStr: string | null | undefined): Date | null {
  if (!dateStr) return null;
  const day = dateStr.trim().slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return null;
  const d = new Date(`${day}T12:00:00.000Z`);
  return Number.isNaN(d.getTime()) ? null : d;
}

function activityDay(dateStr: string | null | undefined): string {
  return dateStr?.trim().slice(0, 10) ?? "unknown";
}

function activityExternalId(row: OpenRouterActivityItem): string {
  const endpoint = row.endpoint_id ?? "na";
  const date = activityDay(row.date);
  const model = row.model ?? "unknown";
  return `openrouter:activity:${date}:${model}:${endpoint}`;
}

function keyDailyExternalId(date: string): string {
  return `openrouter:key-daily:${date}`;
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
  if (Number.isNaN(row.occurredAt.getTime())) {
    throw new Error(`Invalid occurredAt for ${row.externalId}`);
  }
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
        providerId: row.providerId,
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
  skippedActivityRows: number;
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
    let skippedActivityRows = 0;
    let usedKeyDailyFallback = false;

    if (activity && activity.length > 0) {
      for (const row of activity) {
        const occurredAt = noonUtc(row.date);
        if (!occurredAt || !row.model) {
          skippedActivityRows += 1;
          continue;
        }
        upsertUsageEvent({
          providerId: provider.id,
          model: row.model,
          costUsd: row.usage ?? 0,
          occurredAt,
          inputTokens: row.prompt_tokens ?? null,
          outputTokens: row.completion_tokens ?? null,
          units: row.requests ?? null,
          externalId: activityExternalId(row),
          tags,
        });
        activityRows += 1;
      }
      if (activityRows === 0) {
        usedKeyDailyFallback = true;
      }
    } else {
      usedKeyDailyFallback = true;
    }

    if (usedKeyDailyFallback) {
      const day = utcDateString(now);
      const occurredAt = noonUtc(day)!;
      upsertUsageEvent({
        providerId: provider.id,
        model: null,
        costUsd: keyInfo.usage_daily ?? 0,
        occurredAt,
        inputTokens: null,
        outputTokens: null,
        units: null,
        externalId: keyDailyExternalId(day),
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

    const isManagementKey = Boolean(keyInfo.is_management_key);
    db.update(providers)
      .set({
        lastSyncAt: now,
        lastSyncError: null,
        lastSyncMetaJson: {
          isManagementKey,
          usedKeyDailyFallback,
          activityRows,
          usageDaily: keyInfo.usage_daily,
          usageMonthly: keyInfo.usage_monthly,
        },
        updatedAt: now,
        // Keep our stable connection keyLabel — do not adopt OpenRouter's display label
        // (that was creating duplicate provider rows on "Replace key").
      })
      .where(eq(providers.id, provider.id))
      .run();

    return {
      providerId: provider.id,
      keyLabel: provider.keyLabel,
      isManagementKey,
      balanceUsd,
      usageDaily: keyInfo.usage_daily,
      usageMonthly: keyInfo.usage_monthly,
      activityRows,
      skippedActivityRows,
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

/** Connect or update the single primary OpenRouter connection. */
export function upsertOpenRouterConnection(input: {
  encryptedApiKey: string;
  keyLabel?: string;
  defaultTags?: UsageTags;
  displayName?: string;
}) {
  const now = new Date();
  const primary = getPrimaryOpenRouterProvider();

  if (primary) {
    // Delete duplicates first so normalizing keyLabel to "" cannot UNIQUE-fail.
    dedupeOpenRouterProviders(primary.id);

    db.update(providers)
      .set({
        encryptedApiKey: input.encryptedApiKey,
        displayName: input.displayName ?? primary.displayName,
        defaultTagsJson: input.defaultTags ?? primary.defaultTagsJson,
        // Stable connection id — never store OpenRouter's key display label here.
        keyLabel: "",
        lastSyncError: null,
        lastSyncMetaJson: null,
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
      keyLabel: "",
      defaultTagsJson: input.defaultTags ?? {
        source: "provider_sync",
        project: "jobsync",
      },
    })
    .returning()
    .get();

  return inserted;
}

function dedupeOpenRouterProviders(keepId: number) {
  const dupes = db
    .select()
    .from(providers)
    .where(and(eq(providers.slug, OPENROUTER_SLUG), ne(providers.id, keepId)))
    .all();

  for (const d of dupes) {
    db.update(usageEvents)
      .set({ providerId: keepId })
      .where(eq(usageEvents.providerId, d.id))
      .run();
    db.update(balances)
      .set({ providerId: keepId })
      .where(eq(balances.providerId, d.id))
      .run();
    db.delete(providers).where(eq(providers.id, d.id)).run();
  }
}

/** Sync the primary OpenRouter connection only. */
export async function syncAllOpenRouterProviders(): Promise<OpenRouterSyncResult[]> {
  const primary = getPrimaryOpenRouterProvider();
  if (!primary?.encryptedApiKey) return [];

  dedupeOpenRouterProviders(primary.id);
  if (primary.keyLabel !== "") {
    db.update(providers)
      .set({ keyLabel: "", updatedAt: new Date() })
      .where(eq(providers.id, primary.id))
      .run();
  }
  return [await syncOpenRouterProvider(primary.id)];
}

/**
 * Prefer the OpenRouter row that already has keyLabel "" (current replace target),
 * else the newest row with a key, else oldest.
 */
export function getPrimaryOpenRouterProvider() {
  const rows = db
    .select()
    .from(providers)
    .where(eq(providers.slug, OPENROUTER_SLUG))
    .all();
  if (rows.length === 0) return undefined;

  const emptyLabel = rows.find((r) => r.keyLabel === "" && r.encryptedApiKey);
  if (emptyLabel) return emptyLabel;

  const withKey = rows
    .filter((r) => r.encryptedApiKey)
    .sort((a, b) => b.id - a.id);
  if (withKey[0]) return withKey[0];

  return rows.sort((a, b) => a.id - b.id)[0];
}
