import { and, eq } from "drizzle-orm";

import { db } from "@/db";
import {
  alertDeliveries,
  alertRules,
  budgets,
  providers,
  type AlertRule,
  type Budget,
} from "@/db/schema";
import {
  DEFAULT_PROVIDER_ERROR_MIN_COUNT,
  DEFAULT_PROVIDER_ERROR_WINDOW_HOURS,
  listRecurringProviderErrors,
  providerErrorClusterKey,
} from "@/lib/analytics/provider-errors";
import { getEffectiveBalance } from "@/lib/balances";
import { formatUsd } from "@/lib/money";

import { getNotifier } from "./notifiers";
import {
  avgDailySpend,
  budgetSpend,
  periodKey,
  todaySpend,
} from "./spend-window";
import type { AlertPayload, AlertRunSummary } from "./types";

function alreadyDelivered(organizationId: string, fingerprint: string): boolean {
  return Boolean(
    db
      .select({ id: alertDeliveries.id })
      .from(alertDeliveries)
      .where(
        and(
          eq(alertDeliveries.organizationId, organizationId),
          eq(alertDeliveries.fingerprint, fingerprint),
          eq(alertDeliveries.status, "sent"),
        ),
      )
      .get(),
  );
}

async function deliver(
  rule: AlertRule,
  payload: AlertPayload,
  summary: AlertRunSummary,
) {
  summary.checked += 1;
  if (alreadyDelivered(rule.organizationId, payload.fingerprint)) {
    summary.skipped += 1;
    summary.results.push({
      fingerprint: payload.fingerprint,
      status: "skipped",
    });
    return;
  }

  try {
    const notifier = getNotifier(rule.channel);
    await notifier.send(payload, {
      target: rule.target,
      configJson: rule.configJson ?? {},
    });
    db.insert(alertDeliveries)
      .values({
        organizationId: rule.organizationId,
        ruleId: rule.id,
        fingerprint: payload.fingerprint,
        payloadJson: {
          kind: payload.kind,
          title: payload.title,
          body: payload.body,
          meta: payload.meta ?? {},
        },
        deliveredAt: new Date(),
        status: "sent",
      })
      .run();
    summary.sent += 1;
    summary.results.push({
      fingerprint: payload.fingerprint,
      status: "sent",
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    // Do not persist failed fingerprints as "sent" — allow retry on next run.
    summary.failed += 1;
    summary.results.push({
      fingerprint: payload.fingerprint,
      status: "failed",
      error: message,
    });
  }
}

function evalBudgetThresholds(
  budget: Budget,
  rule: AlertRule,
  now: Date,
): AlertPayload[] {
  void rule;
  const spent = budgetSpend(budget, now);
  const pct = budget.amountUsd > 0 ? (spent / budget.amountUsd) * 100 : 0;
  const thresholds = [...(budget.thresholdsJson ?? [50, 80, 100])].sort(
    (a, b) => a - b,
  );
  const key = periodKey(budget.period, now);
  const out: AlertPayload[] = [];

  for (const t of thresholds) {
    if (pct < t) continue;
    out.push({
      kind: "budget",
      title: `Budget ${t}% — ${budget.name}`,
      body: [
        `${formatUsd(spent)} of ${formatUsd(budget.amountUsd)} (${pct.toFixed(0)}%)`,
        `Scope: ${budget.scope}${budget.scopeValue ? `=${budget.scopeValue}` : ""}`,
        `Period: ${budget.period} (${key})`,
      ].join("\n"),
      fingerprint: `budget:${budget.id}:${key}:${t}`,
      meta: {
        budgetId: budget.id,
        spent,
        amountUsd: budget.amountUsd,
        threshold: t,
        pct,
      },
    });
  }
  return out;
}

function evalLowBalance(rule: AlertRule, now: Date): AlertPayload[] {
  const floor =
    typeof rule.configJson.floorUsd === "number"
      ? rule.configJson.floorUsd
      : 5;
  const providerSlug =
    typeof rule.configJson.provider === "string"
      ? rule.configJson.provider
      : null;

  const providerRows = db
    .select()
    .from(providers)
    .where(eq(providers.organizationId, rule.organizationId))
    .all();
  const out: AlertPayload[] = [];

  for (const p of providerRows) {
    if (providerSlug && p.slug !== providerSlug) continue;
    const bal = getEffectiveBalance(p.id, rule.organizationId);
    if (bal.balanceUsd == null) continue;
    if (bal.balanceUsd > floor) continue;

    const day = now.toISOString().slice(0, 10);
    out.push({
      kind: "low_balance",
      title: `Low balance — ${p.displayName}`,
      body: [
        `Balance ${formatUsd(bal.balanceUsd)} is at or below floor ${formatUsd(floor)}.`,
        bal.balanceSource === "manual"
          ? "Estimated from manual seed − spend · top up in Console then Record top-up here."
          : "Top up prepaid credits or pause spend.",
      ].join("\n"),
      fingerprint: `low_balance:${p.id}:${day}:${floor}`,
      meta: {
        providerId: p.id,
        slug: p.slug,
        balanceUsd: bal.balanceUsd,
        balanceSource: bal.balanceSource,
        floorUsd: floor,
      },
    });
  }
  return out;
}

function evalSpike(rule: AlertRule, now: Date): AlertPayload[] {
  const multiplier =
    typeof rule.configJson.multiplier === "number"
      ? rule.configJson.multiplier
      : 2;
  const windowDays =
    typeof rule.configJson.windowDays === "number"
      ? rule.configJson.windowDays
      : 7;

  const today = todaySpend(rule.organizationId, now);
  const avg = avgDailySpend(rule.organizationId, windowDays, now);
  if (avg <= 0) return [];
  if (today < avg * multiplier) return [];

  const day = now.toISOString().slice(0, 10);
  return [
    {
      kind: "spike",
      title: "Spend spike detected",
      body: [
        `Today ${formatUsd(today)} is ≥ ${multiplier}× the ${windowDays}-day average (${formatUsd(avg)}/day).`,
      ].join("\n"),
      fingerprint: `spike:${day}:${multiplier}`,
      meta: { today, avg, multiplier, windowDays },
    },
  ];
}

function evalProviderError(rule: AlertRule, now: Date): AlertPayload[] {
  const minCount =
    typeof rule.configJson.minCount === "number"
      ? rule.configJson.minCount
      : DEFAULT_PROVIDER_ERROR_MIN_COUNT;
  const windowHours =
    typeof rule.configJson.windowHours === "number"
      ? rule.configJson.windowHours
      : DEFAULT_PROVIDER_ERROR_WINDOW_HOURS;

  const clusters = listRecurringProviderErrors(rule.organizationId, {
    minCount,
    windowHours,
    now,
  });
  const day = now.toISOString().slice(0, 10);

  return clusters.map((cluster) => {
    const model = cluster.model?.trim() || "(unknown model)";
    const errorCode = cluster.errorCode?.trim() || "error";
    const statusBit =
      cluster.httpStatus != null ? ` · HTTP ${cluster.httpStatus}` : "";
    return {
      kind: "provider_error" as const,
      title: `Provider errors — ${model}`,
      body: [
        `${cluster.count}× ${cluster.provider} · ${model} · ${errorCode}${statusBit} in ${windowHours}h.`,
        "These calls are not spend — fix the model id or key, then check Recent (raw).",
      ].join("\n"),
      fingerprint: `provider_error:${day}:${providerErrorClusterKey(cluster)}`,
      meta: {
        provider: cluster.provider,
        model: cluster.model,
        errorCode: cluster.errorCode,
        httpStatus: cluster.httpStatus,
        count: cluster.count,
        windowHours,
        minCount,
        lastOccurredAt: cluster.lastOccurredAt.toISOString(),
      },
    };
  });
}

export type RunAlertChecksOptions = {
  /** Limit evaluation to one organization (dashboard trigger). */
  organizationId?: string;
  now?: Date;
};

/** Evaluate enabled alert rules (scoped per rule's org) and deliver via notifiers. */
export async function runAlertChecks(
  opts: RunAlertChecksOptions = {},
): Promise<AlertRunSummary> {
  const now = opts.now ?? new Date();
  const summary: AlertRunSummary = {
    checked: 0,
    sent: 0,
    skipped: 0,
    failed: 0,
    results: [],
  };

  const ruleWhere = opts.organizationId
    ? and(
        eq(alertRules.enabled, true),
        eq(alertRules.organizationId, opts.organizationId),
      )
    : eq(alertRules.enabled, true);

  const rules = db.select().from(alertRules).where(ruleWhere).all();

  for (const rule of rules) {
    let payloads: AlertPayload[] = [];

    if (rule.kind === "budget") {
      const budgetList = rule.budgetId
        ? db
            .select()
            .from(budgets)
            .where(
              and(
                eq(budgets.id, rule.budgetId),
                eq(budgets.organizationId, rule.organizationId),
              ),
            )
            .all()
        : db
            .select()
            .from(budgets)
            .where(
              and(
                eq(budgets.enabled, true),
                eq(budgets.organizationId, rule.organizationId),
              ),
            )
            .all();

      for (const b of budgetList) {
        if (!b.enabled) continue;
        payloads.push(...evalBudgetThresholds(b, rule, now));
      }
    } else if (rule.kind === "low_balance") {
      payloads = evalLowBalance(rule, now);
    } else if (rule.kind === "spike") {
      payloads = evalSpike(rule, now);
    } else if (rule.kind === "provider_error") {
      payloads = evalProviderError(rule, now);
    }

    for (const payload of payloads) {
      await deliver(rule, payload, summary);
    }
  }

  return summary;
}
