import { eq } from "drizzle-orm";

import { db } from "@/db";
import { providers, type UsageTags } from "@/db/schema";
import { decryptSecret } from "@/lib/crypto";
import { mergeTags } from "@/db/tags";

import { OpenAIApiError, fetchAllOrganizationCosts } from "./client";
import {
  dedupeProviders,
  getPrimaryProvider,
  markSyncError,
  markSyncOk,
  noonUtc,
  recordBalance,
  startOfUtcDaySeconds,
  upsertProviderConnection,
  upsertUsageEvent,
} from "../shared";

export const OPENAI_SLUG = "openai";

export type OpenAISyncResult = {
  providerId: number;
  costRows: number;
  daysSynced: number;
  totalUsd: number;
};

function modelFromLineItem(lineItem: string | null | undefined): string {
  if (!lineItem) return "unknown";
  // e.g. "gpt-4o-mini, input_tokens" → keep full line for forensics
  return lineItem;
}

function costExternalId(day: string, lineItem: string): string {
  return `openai:cost:${day}:${lineItem}`;
}

export async function syncOpenAIProvider(
  providerId: number,
): Promise<OpenAISyncResult> {
  const provider = db
    .select()
    .from(providers)
    .where(eq(providers.id, providerId))
    .get();

  if (!provider || provider.slug !== OPENAI_SLUG) {
    throw new Error(`OpenAI provider ${providerId} not found`);
  }
  if (!provider.encryptedApiKey) {
    throw new Error("OpenAI provider has no API key");
  }

  const apiKey = decryptSecret(provider.encryptedApiKey);
  const tags = mergeTags(provider.defaultTagsJson, {
    source: "provider_sync",
  });

  try {
    const startTime = startOfUtcDaySeconds(30);
    const buckets = await fetchAllOrganizationCosts({ apiKey, startTime });

    let costRows = 0;
    let totalUsd = 0;
    const days = new Set<string>();

    for (const bucket of buckets) {
      const day = new Date(bucket.start_time * 1000).toISOString().slice(0, 10);
      const occurredAt = noonUtc(day);
      if (!occurredAt) continue;
      days.add(day);

      for (const row of bucket.results ?? []) {
        const amount = Number(row.amount?.value ?? 0);
        if (!Number.isFinite(amount) || amount === 0) continue;
        const lineItem = row.line_item ?? "total";
        upsertUsageEvent({
          providerSlug: OPENAI_SLUG,
          providerId: provider.id,
          model: modelFromLineItem(lineItem),
          costUsd: amount,
          occurredAt,
          units: row.quantity ?? null,
          externalId: costExternalId(day, lineItem),
          tags,
        });
        costRows += 1;
        totalUsd += amount;
      }
    }

    // OpenAI is typically postpaid — no prepaid balance to store.
    recordBalance(provider.id, null);
    markSyncOk(provider.id, {
      costRows,
      daysSynced: days.size,
      mode: "organization_costs",
    });

    return {
      providerId: provider.id,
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

export function upsertOpenAIConnection(input: {
  encryptedApiKey: string;
  defaultTags?: UsageTags;
  displayName?: string;
}) {
  return upsertProviderConnection({
    slug: OPENAI_SLUG,
    displayName: input.displayName ?? "OpenAI",
    encryptedApiKey: input.encryptedApiKey,
    defaultTags: input.defaultTags,
  });
}

export async function syncAllOpenAIProviders(): Promise<OpenAISyncResult[]> {
  const primary = getPrimaryProvider(OPENAI_SLUG);
  if (!primary?.encryptedApiKey) return [];
  dedupeProviders(OPENAI_SLUG, primary.id);
  return [await syncOpenAIProvider(primary.id)];
}

export function getPrimaryOpenAIProvider() {
  return getPrimaryProvider(OPENAI_SLUG);
}

export { OpenAIApiError };
