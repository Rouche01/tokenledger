import { eq } from "drizzle-orm";

import { db } from "@/db";
import { providers, type UsageTags } from "@/db/schema";
import { decryptSecret } from "@/lib/crypto";

import { JinaApiError, validateJinaApiKey } from "./client";
import {
  getPrimaryProvider,
  listKeyedProviders,
  markSyncError,
  markSyncOk,
  recordBalance,
  upsertProviderConnection,
} from "../shared";

export const JINA_SLUG = "jina";

export type JinaSyncResult = {
  providerId: number;
  keyLabel: string;
  probeModel: string;
  promptTokens: number | null;
  mode: "key_check_only";
  note: string;
};

const NOTE =
  "Jina has no public usage-history or credit-balance API for keys. Sync verifies the key with a tiny embeddings probe (a few tokens). Log production embeds via tagged ingest (unitType=embed); bill sync later if/when APIs allow.";

/**
 * Connect/verify only — keeps the connection warm for tagged embed ingest
 * (default project stylens).
 */
export async function syncJinaProvider(
  providerId: number,
  organizationId?: string,
): Promise<JinaSyncResult> {
  const provider = db
    .select()
    .from(providers)
    .where(eq(providers.id, providerId))
    .get();

  if (
    !provider ||
    provider.slug !== JINA_SLUG ||
    (organizationId && provider.organizationId !== organizationId)
  ) {
    throw new Error(`Jina provider ${providerId} not found`);
  }
  if (!provider.encryptedApiKey) {
    throw new Error("Jina provider has no API key");
  }

  const apiKey = decryptSecret(provider.encryptedApiKey);

  try {
    const { model, promptTokens } = await validateJinaApiKey(apiKey);
    recordBalance(provider.id, null, "api", provider.organizationId);
    markSyncOk(provider.id, {
      mode: "key_check_only",
      note: NOTE,
      probeModel: model,
      promptTokens,
      costRows: 0,
    });
    return {
      providerId: provider.id,
      keyLabel: provider.keyLabel,
      probeModel: model,
      promptTokens,
      mode: "key_check_only",
      note: NOTE,
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    markSyncError(provider.id, message);
    throw err;
  }
}

export function upsertJinaConnection(input: {
  organizationId: string;
  encryptedApiKey: string;
  keyLabel?: string;
  defaultTags?: UsageTags;
  displayName?: string;
}) {
  return upsertProviderConnection({
    organizationId: input.organizationId,
    slug: JINA_SLUG,
    displayName: input.displayName ?? "Jina",
    encryptedApiKey: input.encryptedApiKey,
    keyLabel: input.keyLabel,
    defaultTags: input.defaultTags,
  });
}

export async function syncAllJinaProviders(
  organizationId?: string,
): Promise<JinaSyncResult[]> {
  const results: JinaSyncResult[] = [];
  for (const row of listKeyedProviders(JINA_SLUG, organizationId)) {
    results.push(await syncJinaProvider(row.id, row.organizationId));
  }
  return results;
}

export function getPrimaryJinaProvider(organizationId?: string) {
  return getPrimaryProvider(JINA_SLUG, organizationId);
}

export { JinaApiError };
