import { and, eq } from "drizzle-orm";

import { db } from "@/db";
import {
  providers,
  usageEvents,
  type UnitType,
  type UsageTags,
} from "@/db/schema";
import { hotTagsFrom } from "@/db/tags";

export { recordBalance } from "@/lib/balances";

/** Parse `YYYY-MM-DD` (optional time suffix) to noon UTC. */
export function noonUtc(dateStr: string | null | undefined): Date | null {
  if (!dateStr) return null;
  const day = dateStr.trim().slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return null;
  const d = new Date(`${day}T12:00:00.000Z`);
  return Number.isNaN(d.getTime()) ? null : d;
}

export function utcDateString(d = new Date()): string {
  return d.toISOString().slice(0, 10);
}

/** Unix seconds for start of UTC day N days ago. */
export function startOfUtcDaySeconds(daysAgo: number, now = new Date()): number {
  const d = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()),
  );
  d.setUTCDate(d.getUTCDate() - daysAgo);
  return Math.floor(d.getTime() / 1000);
}

/** Normalize connection label — empty string is the unlabeled/default key. */
export function normalizeKeyLabel(label: string | null | undefined): string {
  return (label ?? "").trim();
}

export function upsertUsageEvent(row: {
  organizationId: string;
  providerSlug: string;
  providerId?: number | null;
  model: string | null;
  costUsd: number;
  occurredAt: Date;
  inputTokens?: number | null;
  outputTokens?: number | null;
  unitType?: UnitType;
  units?: number | null;
  externalId: string;
  tags: UsageTags;
  outcome?: "ok" | "error";
  errorCode?: string | null;
  httpStatus?: number | null;
}) {
  if (Number.isNaN(row.occurredAt.getTime())) {
    throw new Error(`Invalid occurredAt for ${row.externalId}`);
  }
  const hot = hotTagsFrom(row.tags);
  const unitType = row.unitType ?? "tokens";
  const providerId = row.providerId ?? null;
  const outcome = row.outcome ?? "ok";
  const errorCode = row.errorCode?.trim() || null;
  const httpStatus =
    row.httpStatus != null && Number.isFinite(row.httpStatus)
      ? Math.trunc(row.httpStatus)
      : null;
  db.insert(usageEvents)
    .values({
      organizationId: row.organizationId,
      providerId,
      provider: row.providerSlug,
      model: row.model,
      costUsd: row.costUsd,
      occurredAt: row.occurredAt,
      inputTokens: row.inputTokens ?? null,
      outputTokens: row.outputTokens ?? null,
      unitType,
      units: row.units ?? null,
      externalId: row.externalId,
      outcome,
      errorCode,
      httpStatus,
      tagsJson: row.tags,
      ...hot,
    })
    .onConflictDoUpdate({
      target: [
        usageEvents.organizationId,
        usageEvents.provider,
        usageEvents.externalId,
      ],
      set: {
        model: row.model,
        costUsd: row.costUsd,
        occurredAt: row.occurredAt,
        inputTokens: row.inputTokens ?? null,
        outputTokens: row.outputTokens ?? null,
        unitType,
        units: row.units ?? null,
        outcome,
        errorCode,
        httpStatus,
        tagsJson: row.tags,
        providerId,
        ...hot,
      },
    })
    .run();
}

export function listProviders(slug: string, organizationId?: string) {
  const where = organizationId
    ? and(eq(providers.organizationId, organizationId), eq(providers.slug, slug))
    : eq(providers.slug, slug);
  return db
    .select()
    .from(providers)
    .where(where)
    .all()
    .sort((a, b) => a.keyLabel.localeCompare(b.keyLabel) || a.id - b.id);
}

export function listKeyedProviders(slug: string, organizationId?: string) {
  return listProviders(slug, organizationId).filter((p) =>
    Boolean(p.encryptedApiKey),
  );
}

export function getProviderBySlugLabel(
  organizationId: string,
  slug: string,
  keyLabel?: string | null,
) {
  const label = normalizeKeyLabel(keyLabel);
  return db
    .select()
    .from(providers)
    .where(
      and(
        eq(providers.organizationId, organizationId),
        eq(providers.slug, slug),
        eq(providers.keyLabel, label),
      ),
    )
    .get();
}

export function getProviderForOrg(
  providerId: number,
  organizationId: string,
  slug?: string,
) {
  const parts = [
    eq(providers.id, providerId),
    eq(providers.organizationId, organizationId),
  ];
  if (slug) parts.push(eq(providers.slug, slug));
  return db
    .select()
    .from(providers)
    .where(and(...parts))
    .get();
}

/** Prefer unlabeled key, else newest with a key — for status/compat only. */
export function getPrimaryProvider(slug: string, organizationId?: string) {
  const rows = listProviders(slug, organizationId);
  if (rows.length === 0) return undefined;

  const emptyLabel = rows.find((r) => r.keyLabel === "" && r.encryptedApiKey);
  if (emptyLabel) return emptyLabel;

  const withKey = rows
    .filter((r) => r.encryptedApiKey)
    .sort((a, b) => b.id - a.id);
  if (withKey[0]) return withKey[0];

  return rows[0];
}

/**
 * Upsert a connection identified by (organizationId, slug, keyLabel).
 * Does **not** delete sibling keys for the same slug.
 */
export function upsertProviderConnection(input: {
  organizationId: string;
  slug: string;
  displayName: string;
  encryptedApiKey: string;
  keyLabel?: string | null;
  defaultTags?: UsageTags;
}) {
  const now = new Date();
  // Prefer explicit keyLabel; else use project tag as label; else "".
  const keyLabel = normalizeKeyLabel(
    input.keyLabel ?? input.defaultTags?.project ?? "",
  );

  const defaults: UsageTags = input.defaultTags ?? {
    source: "provider_sync",
    ...(keyLabel ? { project: keyLabel } : { project: "jobsync" }),
  };

  const existing = getProviderBySlugLabel(
    input.organizationId,
    input.slug,
    keyLabel,
  );

  if (existing) {
    db.update(providers)
      .set({
        encryptedApiKey: input.encryptedApiKey,
        displayName: input.displayName,
        defaultTagsJson: defaults,
        keyLabel,
        lastSyncError: null,
        lastSyncMetaJson: null,
        updatedAt: now,
      })
      .where(
        and(
          eq(providers.id, existing.id),
          eq(providers.organizationId, input.organizationId),
        ),
      )
      .run();
    return db.select().from(providers).where(eq(providers.id, existing.id)).get()!;
  }

  return db
    .insert(providers)
    .values({
      organizationId: input.organizationId,
      slug: input.slug,
      displayName: input.displayName,
      encryptedApiKey: input.encryptedApiKey,
      keyLabel,
      defaultTagsJson: defaults,
    })
    .returning()
    .get();
}

export function markSyncOk(
  providerId: number,
  meta: NonNullable<(typeof providers.$inferSelect)["lastSyncMetaJson"]>,
) {
  const now = new Date();
  db.update(providers)
    .set({
      lastSyncAt: now,
      lastSyncError: null,
      lastSyncMetaJson: meta,
      updatedAt: now,
    })
    .where(eq(providers.id, providerId))
    .run();
}

export function markSyncError(providerId: number, message: string) {
  const now = new Date();
  db.update(providers)
    .set({
      lastSyncError: message,
      updatedAt: now,
    })
    .where(eq(providers.id, providerId))
    .run();
}
