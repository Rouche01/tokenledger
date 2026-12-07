import { eq } from "drizzle-orm";

import { db } from "@/db";
import { providers, type UsageTags } from "@/db/schema";
import { mergeTags } from "@/db/tags";
import { decryptSecret } from "@/lib/crypto";

import { fetchActivity, fetchCredits, fetchKeyInfo } from "./client";
import type { OpenRouterActivityItem, OpenRouterKeyData } from "./types";
import {
  getPrimaryProvider,
  listKeyedProviders,
  noonUtc,
  recordBalance,
  upsertProviderConnection,
  upsertUsageEvent,
  utcDateString,
} from "../shared";

export const OPENROUTER_SLUG = "openrouter";

function activityDay(dateStr: string | null | undefined): string {
  return dateStr?.trim().slice(0, 10) ?? "unknown";
}

function activityExternalId(
  providerId: number,
  row: OpenRouterActivityItem,
): string {
  const endpoint = row.endpoint_id ?? "na";
  const date = activityDay(row.date);
  const model = row.model ?? "unknown";
  return `openrouter:${providerId}:activity:${date}:${model}:${endpoint}`;
}

function keyDailyExternalId(providerId: number, date: string): string {
  return `openrouter:${providerId}:key-daily:${date}`;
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
  organizationId?: string,
): Promise<OpenRouterSyncResult> {
  const provider = db
    .select()
    .from(providers)
    .where(eq(providers.id, providerId))
    .get();

  if (
    !provider ||
    provider.slug !== OPENROUTER_SLUG ||
    (organizationId && provider.organizationId !== organizationId)
  ) {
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
          organizationId: provider.organizationId,
          providerSlug: OPENROUTER_SLUG,
          providerId: provider.id,
          model: row.model,
          costUsd: row.usage ?? 0,
          occurredAt,
          inputTokens: row.prompt_tokens ?? null,
          outputTokens: row.completion_tokens ?? null,
          units: row.requests ?? null,
          externalId: activityExternalId(provider.id, row),
          tags: mergeTags(tags, {
            ...(row.endpoint_id ? { endpoint: String(row.endpoint_id) } : {}),
            ...(row.provider_name
              ? { upstream: String(row.provider_name) }
              : {}),
          }),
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
        organizationId: provider.organizationId,
        providerSlug: OPENROUTER_SLUG,
        providerId: provider.id,
        model: null,
        costUsd: keyInfo.usage_daily ?? 0,
        occurredAt,
        inputTokens: null,
        outputTokens: null,
        units: null,
        externalId: keyDailyExternalId(provider.id, day),
        tags: mergeTags(tags, { feature: "key_daily_rollup" }),
      });
    }

    const balanceUsd = resolveBalanceUsd(keyInfo, credits);
    recordBalance(provider.id, balanceUsd, "api", provider.organizationId);
    // Preserve limit_remaining nuance via a second write of balanceRaw
    db.update(providers)
      .set({
        lastSyncAt: now,
        lastSyncError: null,
        lastSyncMetaJson: {
          isManagementKey: Boolean(keyInfo.is_management_key),
          usedKeyDailyFallback,
          activityRows,
          usageDaily: keyInfo.usage_daily,
          usageMonthly: keyInfo.usage_monthly,
        },
        updatedAt: now,
      })
      .where(eq(providers.id, provider.id))
      .run();

    const isManagementKey = Boolean(keyInfo.is_management_key);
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

export function upsertOpenRouterConnection(input: {
  organizationId: string;
  encryptedApiKey: string;
  keyLabel?: string;
  defaultTags?: UsageTags;
  displayName?: string;
}) {
  return upsertProviderConnection({
    organizationId: input.organizationId,
    slug: OPENROUTER_SLUG,
    displayName: input.displayName ?? "OpenRouter",
    encryptedApiKey: input.encryptedApiKey,
    keyLabel: input.keyLabel,
    defaultTags: input.defaultTags ?? {
      source: "provider_sync",
      project: input.keyLabel?.trim() || "jobsync",
    },
  });
}

/** Sync every OpenRouter connection that has a key (optionally scoped to one org). */
export async function syncAllOpenRouterProviders(
  organizationId?: string,
): Promise<OpenRouterSyncResult[]> {
  const rows = listKeyedProviders(OPENROUTER_SLUG, organizationId);
  const results: OpenRouterSyncResult[] = [];
  for (const row of rows) {
    results.push(await syncOpenRouterProvider(row.id, row.organizationId));
  }
  return results;
}

export function getPrimaryOpenRouterProvider(organizationId?: string) {
  return getPrimaryProvider(OPENROUTER_SLUG, organizationId);
}

export function listOpenRouterProviders(organizationId?: string) {
  return listKeyedProviders(OPENROUTER_SLUG, organizationId);
}
