import { eq } from "drizzle-orm";

import { db } from "@/db";
import { providers, type UsageTags } from "@/db/schema";
import { mergeTags } from "@/db/tags";
import { decryptSecret } from "@/lib/crypto";

import {
  AnthropicApiError,
  fetchAllCostReport,
  fetchAllUsageReport,
} from "./client";
import type { AnthropicUsageResult } from "./types";
import {
  getPrimaryProvider,
  listKeyedProviders,
  markSyncError,
  markSyncOk,
  noonUtc,
  recordBalance,
  upsertProviderConnection,
  upsertUsageEvent,
  utcDateString,
} from "../shared";

export const ANTHROPIC_SLUG = "anthropic";

export type AnthropicSyncResult = {
  providerId: number;
  keyLabel: string;
  costRows: number;
  usageRows: number;
  daysSynced: number;
  totalUsd: number;
};

/** Anthropic amounts are cents as decimal strings → USD. */
function centsToUsd(amount: string): number {
  const n = Number(amount);
  if (!Number.isFinite(n)) return 0;
  return n / 100;
}

function modelFromResult(row: {
  model?: string | null;
  description?: string | null;
}): string {
  if (row.model) return row.model;
  if (row.description) return row.description;
  return "unknown";
}

function costExternalId(
  providerId: number,
  day: string,
  model: string,
  costType: string | null | undefined,
  tokenType: string | null | undefined,
  description: string | null | undefined,
): string {
  const parts = [
    "anthropic",
    String(providerId),
    "cost",
    day,
    model,
    costType ?? "na",
    tokenType ?? "na",
    description ?? "na",
  ];
  return parts.join(":").slice(0, 240);
}

function usageExternalId(providerId: number, day: string, model: string): string {
  return `anthropic:${providerId}:usage:${day}:${model}`.slice(0, 240);
}

function nTokens(value: number | null | undefined): number {
  const n = Number(value ?? 0);
  return Number.isFinite(n) && n > 0 ? n : 0;
}

function usageTokens(row: AnthropicUsageResult): {
  inputTokens: number;
  outputTokens: number;
} {
  const cacheWrite =
    nTokens(row.cache_creation?.ephemeral_1h_input_tokens) +
    nTokens(row.cache_creation?.ephemeral_5m_input_tokens);
  return {
    inputTokens:
      nTokens(row.uncached_input_tokens) +
      cacheWrite +
      nTokens(row.cache_read_input_tokens),
    outputTokens: nTokens(row.output_tokens),
  };
}

export async function syncAnthropicProvider(
  providerId: number,
  organizationId?: string,
): Promise<AnthropicSyncResult> {
  const provider = db
    .select()
    .from(providers)
    .where(eq(providers.id, providerId))
    .get();

  if (
    !provider ||
    provider.slug !== ANTHROPIC_SLUG ||
    (organizationId && provider.organizationId !== organizationId)
  ) {
    throw new Error(`Anthropic provider ${providerId} not found`);
  }
  if (!provider.encryptedApiKey) {
    throw new Error("Anthropic provider has no API key");
  }

  const apiKey = decryptSecret(provider.encryptedApiKey);
  const tags = mergeTags(provider.defaultTagsJson, {
    source: "provider_sync",
  });

  try {
    const ending = new Date();
    ending.setUTCHours(0, 0, 0, 0);
    ending.setUTCDate(ending.getUTCDate() + 1);
    const starting = new Date(ending);
    starting.setUTCDate(starting.getUTCDate() - 91);

    const buckets = await fetchAllCostReport({
      apiKey,
      startingAt: starting.toISOString(),
      endingAt: ending.toISOString(),
    });

    let costRows = 0;
    let totalUsd = 0;
    const days = new Set<string>();

    for (const bucket of buckets) {
      const day = utcDateString(new Date(bucket.starting_at));
      const occurredAt = noonUtc(day);
      if (!occurredAt) continue;
      days.add(day);

      for (const row of bucket.results ?? []) {
        const costUsd = centsToUsd(row.amount);
        if (costUsd === 0) continue;
        const model = modelFromResult(row);
        upsertUsageEvent({
          organizationId: provider.organizationId,
          providerSlug: ANTHROPIC_SLUG,
          providerId: provider.id,
          model,
          costUsd,
          occurredAt,
          externalId: costExternalId(
            provider.id,
            day,
            model,
            row.cost_type,
            row.token_type,
            row.description,
          ),
          tags,
        });
        costRows += 1;
        totalUsd += costUsd;
      }
    }

    const usageBuckets = await fetchAllUsageReport({
      apiKey,
      startingAt: starting.toISOString(),
      endingAt: ending.toISOString(),
    });

    const usageByDayModel = new Map<
      string,
      { day: string; model: string; inputTokens: number; outputTokens: number }
    >();
    for (const bucket of usageBuckets) {
      const day = utcDateString(new Date(bucket.starting_at));
      if (!noonUtc(day)) continue;
      days.add(day);

      for (const row of bucket.results ?? []) {
        const model = row.model?.trim() || "unknown";
        const tokens = usageTokens(row);
        if (tokens.inputTokens + tokens.outputTokens === 0) continue;
        const key = `${day}:${model}`;
        const existing = usageByDayModel.get(key);
        if (existing) {
          existing.inputTokens += tokens.inputTokens;
          existing.outputTokens += tokens.outputTokens;
        } else {
          usageByDayModel.set(key, { day, model, ...tokens });
        }
      }
    }

    let usageRows = 0;
    for (const row of usageByDayModel.values()) {
      const occurredAt = noonUtc(row.day);
      if (!occurredAt) continue;
      upsertUsageEvent({
        organizationId: provider.organizationId,
        providerSlug: ANTHROPIC_SLUG,
        providerId: provider.id,
        model: row.model,
        costUsd: 0,
        occurredAt,
        inputTokens: row.inputTokens,
        outputTokens: row.outputTokens,
        unitType: "tokens",
        units: null,
        externalId: usageExternalId(provider.id, row.day, row.model),
        tags,
      });
      usageRows += 1;
    }

    recordBalance(provider.id, null, "api", provider.organizationId);
    markSyncOk(provider.id, {
      costRows,
      usageRows,
      daysSynced: days.size,
      mode: "cost_and_usage_report",
    });

    return {
      providerId: provider.id,
      keyLabel: provider.keyLabel,
      costRows,
      usageRows,
      daysSynced: days.size,
      totalUsd,
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    markSyncError(provider.id, message);
    throw err;
  }
}

export function upsertAnthropicConnection(input: {
  organizationId: string;
  encryptedApiKey: string;
  keyLabel?: string;
  defaultTags?: UsageTags;
  displayName?: string;
}) {
  return upsertProviderConnection({
    organizationId: input.organizationId,
    slug: ANTHROPIC_SLUG,
    displayName: input.displayName ?? "Anthropic",
    encryptedApiKey: input.encryptedApiKey,
    keyLabel: input.keyLabel,
    defaultTags: input.defaultTags,
  });
}

export async function syncAllAnthropicProviders(
  organizationId?: string,
): Promise<AnthropicSyncResult[]> {
  const results: AnthropicSyncResult[] = [];
  for (const row of listKeyedProviders(ANTHROPIC_SLUG, organizationId)) {
    results.push(await syncAnthropicProvider(row.id, row.organizationId));
  }
  return results;
}

export function getPrimaryAnthropicProvider(organizationId?: string) {
  return getPrimaryProvider(ANTHROPIC_SLUG, organizationId);
}

export { AnthropicApiError };
