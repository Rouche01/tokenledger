import { eq } from "drizzle-orm";

import { db } from "@/db";
import { providers, type UsageTags } from "@/db/schema";
import { mergeTags } from "@/db/tags";
import { decryptSecret } from "@/lib/crypto";

import { AnthropicApiError, fetchAllCostReport } from "./client";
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

export async function syncAnthropicProvider(
  providerId: number,
): Promise<AnthropicSyncResult> {
  const provider = db
    .select()
    .from(providers)
    .where(eq(providers.id, providerId))
    .get();

  if (!provider || provider.slug !== ANTHROPIC_SLUG) {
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

    recordBalance(provider.id, null);
    markSyncOk(provider.id, {
      costRows,
      daysSynced: days.size,
      mode: "cost_report",
    });

    return {
      providerId: provider.id,
      keyLabel: provider.keyLabel,
      costRows,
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
  encryptedApiKey: string;
  keyLabel?: string;
  defaultTags?: UsageTags;
  displayName?: string;
}) {
  return upsertProviderConnection({
    slug: ANTHROPIC_SLUG,
    displayName: input.displayName ?? "Anthropic",
    encryptedApiKey: input.encryptedApiKey,
    keyLabel: input.keyLabel,
    defaultTags: input.defaultTags,
  });
}

export async function syncAllAnthropicProviders(): Promise<AnthropicSyncResult[]> {
  const results: AnthropicSyncResult[] = [];
  for (const row of listKeyedProviders(ANTHROPIC_SLUG)) {
    results.push(await syncAnthropicProvider(row.id));
  }
  return results;
}

export function getPrimaryAnthropicProvider() {
  return getPrimaryProvider(ANTHROPIC_SLUG);
}

export { AnthropicApiError };
