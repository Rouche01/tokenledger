import { eq } from "drizzle-orm";

import { db } from "@/db";
import { providers, type UsageTags } from "@/db/schema";
import { decryptSecret } from "@/lib/crypto";

import { GeminiApiError, validateGeminiApiKey } from "./client";
import {
  getPrimaryProvider,
  listKeyedProviders,
  markSyncError,
  markSyncOk,
  recordBalance,
  upsertProviderConnection,
} from "../shared";

export const GEMINI_SLUG = "gemini";

export type GeminiSyncResult = {
  providerId: number;
  keyLabel: string;
  modelCount: number;
  mode: "key_check_only";
  note: string;
};

const NOTE =
  "Gemini API keys have no usage/cost endpoint. Key verified via models.list. Spend sync needs Cloud Billing export or tagged ingest (planned).";

/**
 * Connect/verify only — Gemini Developer API does not expose org costs.
 * Keeps the connection warm for future ingest tagging.
 */
export async function syncGeminiProvider(
  providerId: number,
  organizationId?: string,
): Promise<GeminiSyncResult> {
  const provider = db
    .select()
    .from(providers)
    .where(eq(providers.id, providerId))
    .get();

  if (
    !provider ||
    provider.slug !== GEMINI_SLUG ||
    (organizationId && provider.organizationId !== organizationId)
  ) {
    throw new Error(`Gemini provider ${providerId} not found`);
  }
  if (!provider.encryptedApiKey) {
    throw new Error("Gemini provider has no API key");
  }

  const apiKey = decryptSecret(provider.encryptedApiKey);

  try {
    const { modelCount } = await validateGeminiApiKey(apiKey);
    recordBalance(provider.id, null, "api", provider.organizationId);
    markSyncOk(provider.id, {
      mode: "key_check_only",
      note: NOTE,
      modelCount,
      costRows: 0,
    });
    return {
      providerId: provider.id,
      keyLabel: provider.keyLabel,
      modelCount,
      mode: "key_check_only",
      note: NOTE,
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    markSyncError(provider.id, message);
    throw err;
  }
}

export function upsertGeminiConnection(input: {
  organizationId: string;
  encryptedApiKey: string;
  keyLabel?: string;
  defaultTags?: UsageTags;
  displayName?: string;
}) {
  return upsertProviderConnection({
    organizationId: input.organizationId,
    slug: GEMINI_SLUG,
    displayName: input.displayName ?? "Gemini",
    encryptedApiKey: input.encryptedApiKey,
    keyLabel: input.keyLabel,
    defaultTags: input.defaultTags,
  });
}

export async function syncAllGeminiProviders(
  organizationId?: string,
): Promise<GeminiSyncResult[]> {
  const results: GeminiSyncResult[] = [];
  for (const row of listKeyedProviders(GEMINI_SLUG, organizationId)) {
    results.push(await syncGeminiProvider(row.id, row.organizationId));
  }
  return results;
}

export function getPrimaryGeminiProvider(organizationId?: string) {
  return getPrimaryProvider(GEMINI_SLUG, organizationId);
}

export { GeminiApiError };
