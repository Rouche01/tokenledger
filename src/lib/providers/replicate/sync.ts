import { eq } from "drizzle-orm";

import { db } from "@/db";
import { providers, type UsageTags } from "@/db/schema";
import { decryptSecret } from "@/lib/crypto";

import {
  ReplicateApiError,
  validateReplicateApiKey,
} from "./client";
import {
  getPrimaryProvider,
  listKeyedProviders,
  markSyncError,
  markSyncOk,
  recordBalance,
  upsertProviderConnection,
} from "../shared";

export const REPLICATE_SLUG = "replicate";

export type ReplicateSyncResult = {
  providerId: number;
  keyLabel: string;
  username: string | null;
  mode: "key_check_only";
  note: string;
};

const NOTE =
  "Replicate API tokens have no public usage/cost or credit-balance endpoint. Key verified via account.get. Log predictions with tagged ingest (unitType image|embed|request); bill sync later if/when APIs allow.";

/**
 * Connect/verify only — Replicate does not expose org costs on the API token.
 * Keeps the connection warm for tagged ingest (default project stylens).
 */
export async function syncReplicateProvider(
  providerId: number,
  organizationId?: string,
): Promise<ReplicateSyncResult> {
  const provider = db
    .select()
    .from(providers)
    .where(eq(providers.id, providerId))
    .get();

  if (
    !provider ||
    provider.slug !== REPLICATE_SLUG ||
    (organizationId && provider.organizationId !== organizationId)
  ) {
    throw new Error(`Replicate provider ${providerId} not found`);
  }
  if (!provider.encryptedApiKey) {
    throw new Error("Replicate provider has no API key");
  }

  const apiKey = decryptSecret(provider.encryptedApiKey);

  try {
    const { account } = await validateReplicateApiKey(apiKey);
    const username =
      typeof account.username === "string" && account.username.trim()
        ? account.username.trim()
        : null;
    recordBalance(provider.id, null, "api", provider.organizationId);
    markSyncOk(provider.id, {
      mode: "key_check_only",
      note: NOTE,
      username,
      accountType: account.type ?? null,
      costRows: 0,
    });
    return {
      providerId: provider.id,
      keyLabel: provider.keyLabel,
      username,
      mode: "key_check_only",
      note: NOTE,
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    markSyncError(provider.id, message);
    throw err;
  }
}

export function upsertReplicateConnection(input: {
  organizationId: string;
  encryptedApiKey: string;
  keyLabel?: string;
  defaultTags?: UsageTags;
  displayName?: string;
}) {
  return upsertProviderConnection({
    organizationId: input.organizationId,
    slug: REPLICATE_SLUG,
    displayName: input.displayName ?? "Replicate",
    encryptedApiKey: input.encryptedApiKey,
    keyLabel: input.keyLabel,
    defaultTags: input.defaultTags,
  });
}

export async function syncAllReplicateProviders(
  organizationId?: string,
): Promise<ReplicateSyncResult[]> {
  const results: ReplicateSyncResult[] = [];
  for (const row of listKeyedProviders(REPLICATE_SLUG, organizationId)) {
    results.push(await syncReplicateProvider(row.id, row.organizationId));
  }
  return results;
}

export function getPrimaryReplicateProvider(organizationId?: string) {
  return getPrimaryProvider(REPLICATE_SLUG, organizationId);
}

export { ReplicateApiError };
