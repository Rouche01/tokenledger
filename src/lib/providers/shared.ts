import { and, eq, ne } from "drizzle-orm";

import { db } from "@/db";
import {
  balances,
  providers,
  usageEvents,
  type UnitType,
  type UsageTags,
} from "@/db/schema";
import { hotTagsFrom } from "@/db/tags";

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

export function upsertUsageEvent(row: {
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
}) {
  if (Number.isNaN(row.occurredAt.getTime())) {
    throw new Error(`Invalid occurredAt for ${row.externalId}`);
  }
  const hot = hotTagsFrom(row.tags);
  const unitType = row.unitType ?? "tokens";
  const providerId = row.providerId ?? null;
  db.insert(usageEvents)
    .values({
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
      tagsJson: row.tags,
      ...hot,
    })
    .onConflictDoUpdate({
      target: [usageEvents.provider, usageEvents.externalId],
      set: {
        model: row.model,
        costUsd: row.costUsd,
        occurredAt: row.occurredAt,
        inputTokens: row.inputTokens ?? null,
        outputTokens: row.outputTokens ?? null,
        unitType,
        units: row.units ?? null,
        tagsJson: row.tags,
        providerId,
        ...hot,
      },
    })
    .run();
}

export function getPrimaryProvider(slug: string) {
  const rows = db
    .select()
    .from(providers)
    .where(eq(providers.slug, slug))
    .all();
  if (rows.length === 0) return undefined;

  const emptyLabel = rows.find((r) => r.keyLabel === "" && r.encryptedApiKey);
  if (emptyLabel) return emptyLabel;

  const withKey = rows
    .filter((r) => r.encryptedApiKey)
    .sort((a, b) => b.id - a.id);
  if (withKey[0]) return withKey[0];

  return rows.sort((a, b) => a.id - b.id)[0];
}

export function dedupeProviders(slug: string, keepId: number) {
  const dupes = db
    .select()
    .from(providers)
    .where(and(eq(providers.slug, slug), ne(providers.id, keepId)))
    .all();

  for (const d of dupes) {
    db.update(usageEvents)
      .set({ providerId: keepId })
      .where(eq(usageEvents.providerId, d.id))
      .run();
    db.update(balances)
      .set({ providerId: keepId })
      .where(eq(balances.providerId, d.id))
      .run();
    db.delete(providers).where(eq(providers.id, d.id)).run();
  }
}

export function upsertProviderConnection(input: {
  slug: string;
  displayName: string;
  encryptedApiKey: string;
  defaultTags?: UsageTags;
}) {
  const now = new Date();
  const primary = getPrimaryProvider(input.slug);

  if (primary) {
    dedupeProviders(input.slug, primary.id);
    db.update(providers)
      .set({
        encryptedApiKey: input.encryptedApiKey,
        displayName: input.displayName,
        defaultTagsJson: input.defaultTags ?? primary.defaultTagsJson,
        keyLabel: "",
        lastSyncError: null,
        lastSyncMetaJson: null,
        updatedAt: now,
      })
      .where(eq(providers.id, primary.id))
      .run();
    return db.select().from(providers).where(eq(providers.id, primary.id)).get()!;
  }

  return db
    .insert(providers)
    .values({
      slug: input.slug,
      displayName: input.displayName,
      encryptedApiKey: input.encryptedApiKey,
      keyLabel: "",
      defaultTagsJson: input.defaultTags ?? {
        source: "provider_sync",
        project: "jobsync",
      },
    })
    .returning()
    .get();
}

export function recordBalance(providerId: number, balanceUsd: number | null) {
  const now = new Date();
  db.insert(balances)
    .values({
      providerId,
      balanceUsd,
      balanceRaw: balanceUsd,
      currency: "USD",
      observedAt: now,
    })
    .run();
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
