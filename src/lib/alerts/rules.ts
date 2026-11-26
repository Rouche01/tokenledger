import { eq } from "drizzle-orm";

import { db } from "@/db";
import {
  alertRules,
  type AlertChannel,
  type AlertKind,
  type NewAlertRule,
} from "@/db/schema";
import { encryptSecret } from "@/lib/crypto";

export function listAlertRules() {
  return db.select().from(alertRules).all();
}

export function getAlertRule(id: number) {
  return db.select().from(alertRules).where(eq(alertRules.id, id)).get();
}

export function createAlertRule(input: {
  kind: AlertKind;
  channel?: AlertChannel;
  target: string;
  budgetId?: number | null;
  configJson?: Record<string, unknown>;
  /** Plain Telegram bot token — stored encrypted in configJson. */
  botToken?: string;
  enabled?: boolean;
}) {
  const now = new Date();
  const configJson = { ...(input.configJson ?? {}) };
  if (input.botToken) {
    configJson.botTokenEncrypted = encryptSecret(input.botToken);
    delete configJson.botToken;
  }

  return db
    .insert(alertRules)
    .values({
      kind: input.kind,
      channel: input.channel ?? "telegram",
      target: input.target,
      budgetId: input.budgetId ?? null,
      configJson,
      enabled: input.enabled ?? true,
      createdAt: now,
      updatedAt: now,
    } satisfies NewAlertRule)
    .returning()
    .get();
}

export function updateAlertRule(
  id: number,
  patch: Partial<{
    kind: AlertKind;
    channel: AlertChannel;
    target: string;
    budgetId: number | null;
    configJson: Record<string, unknown>;
    botToken: string;
    enabled: boolean;
  }>,
) {
  const now = new Date();
  const existing = getAlertRule(id);
  if (!existing) return undefined;

  const configJson = {
    ...(existing.configJson ?? {}),
    ...(patch.configJson ?? {}),
  };
  if (patch.botToken) {
    configJson.botTokenEncrypted = encryptSecret(patch.botToken);
    delete configJson.botToken;
  }

  const { botToken: _b, configJson: _c, ...rest } = patch;
  db.update(alertRules)
    .set({
      ...rest,
      configJson,
      updatedAt: now,
    })
    .where(eq(alertRules.id, id))
    .run();
  return getAlertRule(id);
}

export function deleteAlertRule(id: number) {
  db.delete(alertRules).where(eq(alertRules.id, id)).run();
}

/** Safe view — never returns encrypted token plaintext. */
export function listAlertRulesPublic() {
  return listAlertRules().map((r) => ({
    id: r.id,
    kind: r.kind,
    channel: r.channel,
    target: r.target,
    budgetId: r.budgetId,
    enabled: r.enabled,
    hasBotToken: Boolean(
      r.configJson &&
        typeof r.configJson.botTokenEncrypted === "string",
    ),
    config: {
      floorUsd: r.configJson?.floorUsd,
      provider: r.configJson?.provider,
      multiplier: r.configJson?.multiplier,
      windowDays: r.configJson?.windowDays,
    },
    lastSyncError: null as string | null,
    createdAt: r.createdAt,
  }));
}
