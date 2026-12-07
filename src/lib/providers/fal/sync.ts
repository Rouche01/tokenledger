import { eq } from "drizzle-orm";

import { db } from "@/db";
import { providers, type UnitType, type UsageTags } from "@/db/schema";
import { mergeTags } from "@/db/tags";
import { decryptSecret } from "@/lib/crypto";

import {
  FalApiError,
  fetchFalBillingEvents,
  fetchFalCredits,
  validateFalApiKey,
} from "./client";
import { featureForFalEndpoint } from "./models";
import { falBillingExternalId } from "./match";
import { reconcileFalIngestCosts } from "./reconcile";
import type { FalBillingEvent } from "./types";
import {
  getPrimaryProvider,
  listKeyedProviders,
  markSyncError,
  markSyncOk,
  recordBalance,
  upsertProviderConnection,
  upsertUsageEvent,
} from "../shared";

export const FAL_SLUG = "fal";

export type FalSyncResult = {
  providerId: number;
  keyLabel: string;
  eventRows: number;
  totalUsd: number;
  balanceUsd: number | null;
  mode: "billing_events";
  reconcile: {
    matched: number;
    updated: number;
    unmatchedSync: number;
  };
};

function unitTypeFromFal(unit: string | undefined): UnitType {
  const u = (unit ?? "").toLowerCase();
  if (u === "image" || u === "images") return "image";
  if (u === "embed" || u === "embedding" || u === "embeddings") return "embed";
  if (u === "search") return "search";
  if (u === "token" || u === "tokens") return "tokens";
  return "request";
}

function costFromEvent(ev: FalBillingEvent): number {
  if (typeof ev.cost_total === "number" && Number.isFinite(ev.cost_total)) {
    return ev.cost_total;
  }
  if (
    typeof ev.cost_estimate_nano_usd === "number" &&
    Number.isFinite(ev.cost_estimate_nano_usd)
  ) {
    return ev.cost_estimate_nano_usd / 1_000_000_000;
  }
  return 0;
}

export async function syncFalProvider(
  providerId: number,
  organizationId?: string,
): Promise<FalSyncResult> {
  const provider = db
    .select()
    .from(providers)
    .where(eq(providers.id, providerId))
    .get();

  if (
    !provider ||
    provider.slug !== FAL_SLUG ||
    (organizationId && provider.organizationId !== organizationId)
  ) {
    throw new Error(`Fal provider ${providerId} not found`);
  }
  if (!provider.encryptedApiKey) {
    throw new Error("Fal provider has no API key");
  }

  const apiKey = decryptSecret(provider.encryptedApiKey);
  const baseTags = mergeTags(provider.defaultTagsJson, {
    source: "provider_sync",
  });

  try {
    // Fal caps range at 90 days; `end` is exclusive so (today-89) → tomorrow = 90d.
    const start = new Date();
    start.setUTCHours(0, 0, 0, 0);
    start.setUTCDate(start.getUTCDate() - 89);
    const end = new Date();
    end.setUTCHours(0, 0, 0, 0);
    end.setUTCDate(end.getUTCDate() + 1);

    const [events, balanceUsd] = await Promise.all([
      fetchFalBillingEvents({
        apiKey,
        start: start.toISOString().slice(0, 10),
        end: end.toISOString().slice(0, 10),
      }),
      fetchFalCredits(apiKey).catch(() => null),
    ]);

    let eventRows = 0;
    let totalUsd = 0;

    for (const ev of events) {
      const costUsd = costFromEvent(ev);
      if (!Number.isFinite(costUsd)) continue;
      const occurredAt = new Date(ev.timestamp);
      if (Number.isNaN(occurredAt.getTime())) continue;

      const feature = featureForFalEndpoint(ev.endpoint_id);
      const falTags = ev.tags ?? {};
      const tags: UsageTags = mergeTags(baseTags, {
        ...(feature ? { feature } : {}),
        ...(falTags.project ? { project: falTags.project } : {}),
        ...(falTags.feature && !feature ? { feature: falTags.feature } : {}),
        ...(falTags.agent ? { agent: falTags.agent } : {}),
      });

      const units = ev.output_units ?? ev.quantity ?? null;

      upsertUsageEvent({
        organizationId: provider.organizationId,
        providerSlug: FAL_SLUG,
        providerId: provider.id,
        model: ev.endpoint_id || null,
        costUsd,
        occurredAt,
        unitType: unitTypeFromFal(ev.unit),
        units,
        externalId: falBillingExternalId(provider.id, ev.request_id || "unknown"),
        tags,
      });
      eventRows += 1;
      totalUsd += costUsd;
    }

    recordBalance(provider.id, balanceUsd, "api", provider.organizationId);
    const reconcile = reconcileFalIngestCosts({
      providerId: provider.id,
      organizationId: provider.organizationId,
    });
    markSyncOk(provider.id, {
      mode: "billing_events",
      costRows: eventRows,
      eventRows,
      totalUsd,
      balanceUsd,
      reconcile,
    });

    return {
      providerId: provider.id,
      keyLabel: provider.keyLabel,
      eventRows,
      totalUsd,
      balanceUsd,
      mode: "billing_events",
      reconcile: {
        matched: reconcile.matched,
        updated: reconcile.updated,
        unmatchedSync: reconcile.unmatchedSync,
      },
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    markSyncError(provider.id, message);
    throw err;
  }
}

export function upsertFalConnection(input: {
  organizationId: string;
  encryptedApiKey: string;
  keyLabel?: string;
  defaultTags?: UsageTags;
  displayName?: string;
}) {
  return upsertProviderConnection({
    organizationId: input.organizationId,
    slug: FAL_SLUG,
    displayName: input.displayName ?? "Fal",
    encryptedApiKey: input.encryptedApiKey,
    keyLabel: input.keyLabel,
    defaultTags: input.defaultTags ?? {
      source: "provider_sync",
      project: input.keyLabel?.trim() || "stylens",
    },
  });
}

export async function syncAllFalProviders(
  organizationId?: string,
): Promise<FalSyncResult[]> {
  const results: FalSyncResult[] = [];
  for (const row of listKeyedProviders(FAL_SLUG, organizationId)) {
    results.push(await syncFalProvider(row.id, row.organizationId));
  }
  return results;
}

export function getPrimaryFalProvider(organizationId?: string) {
  return getPrimaryProvider(FAL_SLUG, organizationId);
}

export { FalApiError, validateFalApiKey };
