import { eq } from "drizzle-orm";

import { db } from "@/db";
import { providers, type UsageTags } from "@/db/schema";
import { decryptSecret } from "@/lib/crypto";
import { mergeTags } from "@/db/tags";

import { OpenAIApiError, fetchAllOrganizationCosts } from "./client";
import {
  getPrimaryProvider,
  listKeyedProviders,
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
  keyLabel: string;
  costRows: number;
  daysSynced: number;
  totalUsd: number;
};

function modelFromLineItem(lineItem: string | null | undefined): string {
  if (!lineItem) return "unknown";
  return lineItem;
}

function costExternalId(
  providerId: number,
  day: string,
  lineItem: string,
): string {
  return `openai:${providerId}:cost:${day}:${lineItem}`;
}

/** Map cost-report quantity onto token columns when the line is billed in tokens. */
function volumeFromCostRow(row: {
  line_item?: string | null;
  quantity?: number | null;
  quantity_unit?: string | null;
}): {
  inputTokens: number | null;
  outputTokens: number | null;
  units: number | null;
  unitType: "tokens" | "image" | "request";
} {
  const quantity =
    row.quantity != null && Number.isFinite(Number(row.quantity))
      ? Number(row.quantity)
      : null;
  const unit = (row.quantity_unit ?? "").trim().toLowerCase();
  const line = (row.line_item ?? "").toLowerCase();
  const tokenUnit =
    unit === "tokens" ||
    unit === "token" ||
    (!unit && /\b(input|output|cached)\b/.test(line));

  if (tokenUnit && quantity != null) {
    const isOutput = /\boutput\b/.test(line);
    return {
      inputTokens: isOutput ? null : quantity,
      outputTokens: isOutput ? quantity : null,
      units: null,
      unitType: "tokens",
    };
  }

  const unitType =
    unit === "image" || unit === "images"
      ? "image"
      : quantity != null
        ? "request"
        : "tokens";
  return {
    inputTokens: null,
    outputTokens: null,
    units: quantity,
    unitType,
  };
}

export async function syncOpenAIProvider(
  providerId: number,
  organizationId?: string,
): Promise<OpenAISyncResult> {
  const provider = db
    .select()
    .from(providers)
    .where(eq(providers.id, providerId))
    .get();

  if (
    !provider ||
    provider.slug !== OPENAI_SLUG ||
    (organizationId && provider.organizationId !== organizationId)
  ) {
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
    const startTime = startOfUtcDaySeconds(90);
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
        const volume = volumeFromCostRow(row);
        upsertUsageEvent({
          organizationId: provider.organizationId,
          providerSlug: OPENAI_SLUG,
          providerId: provider.id,
          model: modelFromLineItem(lineItem),
          costUsd: amount,
          occurredAt,
          inputTokens: volume.inputTokens,
          outputTokens: volume.outputTokens,
          unitType: volume.unitType,
          units: volume.units,
          externalId: costExternalId(provider.id, day, lineItem),
          tags,
        });
        costRows += 1;
        totalUsd += amount;
      }
    }

    recordBalance(provider.id, null, "api", provider.organizationId);
    markSyncOk(provider.id, {
      costRows,
      daysSynced: days.size,
      mode: "organization_costs",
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

export function upsertOpenAIConnection(input: {
  organizationId: string;
  encryptedApiKey: string;
  keyLabel?: string;
  defaultTags?: UsageTags;
  displayName?: string;
}) {
  return upsertProviderConnection({
    organizationId: input.organizationId,
    slug: OPENAI_SLUG,
    displayName: input.displayName ?? "OpenAI",
    encryptedApiKey: input.encryptedApiKey,
    keyLabel: input.keyLabel,
    defaultTags: input.defaultTags,
  });
}

export async function syncAllOpenAIProviders(
  organizationId?: string,
): Promise<OpenAISyncResult[]> {
  const results: OpenAISyncResult[] = [];
  for (const row of listKeyedProviders(OPENAI_SLUG, organizationId)) {
    results.push(await syncOpenAIProvider(row.id, row.organizationId));
  }
  return results;
}

export function getPrimaryOpenAIProvider(organizationId?: string) {
  return getPrimaryProvider(OPENAI_SLUG, organizationId);
}

export { OpenAIApiError };
