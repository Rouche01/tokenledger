import { and, eq } from "drizzle-orm";

import { db } from "@/db";
import {
  alertRules,
  type AlertChannel,
  type AlertKind,
  type NewAlertRule,
} from "@/db/schema";
import { encryptSecret } from "@/lib/crypto";

import { getBudget } from "./budgets";

export function listAlertRules(organizationId: string) {
  return db
    .select()
    .from(alertRules)
    .where(eq(alertRules.organizationId, organizationId))
    .all();
}

export function getAlertRule(id: number, organizationId: string) {
  return db
    .select()
    .from(alertRules)
    .where(
      and(eq(alertRules.id, id), eq(alertRules.organizationId, organizationId)),
    )
    .get();
}

export function createAlertRule(
  organizationId: string,
  input: {
    kind: AlertKind;
    channel?: AlertChannel;
    target: string;
    budgetId?: number | null;
    configJson?: Record<string, unknown>;
    /** Plain Telegram bot token — stored encrypted in configJson. */
    botToken?: string;
    enabled?: boolean;
  },
) {
  if (input.budgetId != null && !getBudget(input.budgetId, organizationId)) {
    throw new Error("Budget not found in organization");
  }

  const now = new Date();
  const configJson = { ...(input.configJson ?? {}) };
  if (input.botToken) {
    configJson.botTokenEncrypted = encryptSecret(input.botToken);
    delete configJson.botToken;
  }

  return db
    .insert(alertRules)
    .values({
      organizationId,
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
  organizationId: string,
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
  const existing = getAlertRule(id, organizationId);
  if (!existing) return undefined;

  if (patch.budgetId != null && !getBudget(patch.budgetId, organizationId)) {
    throw new Error("Budget not found in organization");
  }

  const configJson = {
    ...(existing.configJson ?? {}),
    ...(patch.configJson ?? {}),
  };
  if (patch.botToken) {
    configJson.botTokenEncrypted = encryptSecret(patch.botToken);
    delete configJson.botToken;
  }

  const { botToken: _b, configJson: _c, ...rest } = patch;
  void _b;
  void _c;
  db.update(alertRules)
    .set({
      ...rest,
      configJson,
      updatedAt: now,
    })
    .where(
      and(eq(alertRules.id, id), eq(alertRules.organizationId, organizationId)),
    )
    .run();
  return getAlertRule(id, organizationId);
}

export function deleteAlertRule(id: number, organizationId: string) {
  db.delete(alertRules)
    .where(
      and(eq(alertRules.id, id), eq(alertRules.organizationId, organizationId)),
    )
    .run();
}

/** Safe view — never returns encrypted token plaintext. */
export function listAlertRulesPublic(organizationId: string) {
  return listAlertRules(organizationId).map((r) => ({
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
      minCount: r.configJson?.minCount,
      windowHours: r.configJson?.windowHours,
    },
    lastSyncError: null as string | null,
    createdAt: r.createdAt,
  }));
}
