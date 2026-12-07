import { eq } from "drizzle-orm";

import { db } from "@/db";
import { providers, type UsageTags } from "@/db/schema";
import { decryptSecret } from "@/lib/crypto";

import {
  DeepSeekApiError,
  fetchDeepSeekBalance,
} from "./client";
import {
  getPrimaryProvider,
  listKeyedProviders,
  markSyncError,
  markSyncOk,
  recordBalance,
  upsertProviderConnection,
} from "../shared";

export const DEEPSEEK_SLUG = "deepseek";

export type DeepSeekSyncResult = {
  providerId: number;
  keyLabel: string;
  balanceUsd: number | null;
  isAvailable: boolean | null;
  currencies: string[];
  mode: "balance_only";
  note: string;
};

const NOTE =
  "DeepSeek exposes prepaid balance via GET /user/balance but no usage-history API. Sync stores USD wallet when present; project spend comes from tagged ingest / from-response (adapter=deepseek, OpenAI-compatible chat JSON).";

/**
 * Verify key + record USD balance when the account has a USD row.
 * CNY-only wallets leave balance null (amounts stay in sync meta).
 */
export async function syncDeepSeekProvider(
  providerId: number,
  organizationId?: string,
): Promise<DeepSeekSyncResult> {
  const provider = db
    .select()
    .from(providers)
    .where(eq(providers.id, providerId))
    .get();

  if (
    !provider ||
    provider.slug !== DEEPSEEK_SLUG ||
    (organizationId && provider.organizationId !== organizationId)
  ) {
    throw new Error(`DeepSeek provider ${providerId} not found`);
  }
  if (!provider.encryptedApiKey) {
    throw new Error("DeepSeek provider has no API key");
  }

  const apiKey = decryptSecret(provider.encryptedApiKey);

  try {
    const { balanceUsd, isAvailable, currencies } =
      await fetchDeepSeekBalance(apiKey);
    recordBalance(provider.id, balanceUsd, "api", provider.organizationId);
    markSyncOk(provider.id, {
      mode: "balance_only",
      note: NOTE,
      balanceUsd,
      isAvailable,
      currencies,
      costRows: 0,
    });
    return {
      providerId: provider.id,
      keyLabel: provider.keyLabel,
      balanceUsd,
      isAvailable,
      currencies,
      mode: "balance_only",
      note: NOTE,
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    markSyncError(provider.id, message);
    throw err;
  }
}

export function upsertDeepSeekConnection(input: {
  organizationId: string;
  encryptedApiKey: string;
  keyLabel?: string;
  defaultTags?: UsageTags;
  displayName?: string;
}) {
  return upsertProviderConnection({
    organizationId: input.organizationId,
    slug: DEEPSEEK_SLUG,
    displayName: input.displayName ?? "DeepSeek",
    encryptedApiKey: input.encryptedApiKey,
    keyLabel: input.keyLabel,
    defaultTags: input.defaultTags,
  });
}

export async function syncAllDeepSeekProviders(
  organizationId?: string,
): Promise<DeepSeekSyncResult[]> {
  const results: DeepSeekSyncResult[] = [];
  for (const row of listKeyedProviders(DEEPSEEK_SLUG, organizationId)) {
    results.push(await syncDeepSeekProvider(row.id, row.organizationId));
  }
  return results;
}

export function getPrimaryDeepSeekProvider(organizationId?: string) {
  return getPrimaryProvider(DEEPSEEK_SLUG, organizationId);
}

export { DeepSeekApiError };
