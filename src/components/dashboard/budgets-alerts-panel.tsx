"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { formatUsd } from "@/lib/money";

type BudgetRow = {
  id: number;
  name: string;
  scope: string;
  scopeValue: string | null;
  amountUsd: number;
  period: string;
  enabled: boolean;
  spentUsd: number;
  pct: number;
  periodKey: string;
};

type RuleRow = {
  id: number;
  kind: string;
  channel: string;
  target: string;
  budgetId: number | null;
  enabled: boolean;
  hasBotToken: boolean;
  config: {
    floorUsd?: unknown;
    provider?: unknown;
    multiplier?: unknown;
    windowDays?: unknown;
  };
};

export function BudgetsAlertsPanel({
  budgets,
  rules,
}: {
  budgets: BudgetRow[];
  rules: RuleRow[];
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);

  const [budgetName, setBudgetName] = useState("Monthly global");
  const [budgetAmount, setBudgetAmount] = useState("50");
  const [budgetPeriod, setBudgetPeriod] = useState("monthly");

  const [ruleKind, setRuleKind] = useState("budget");
  const [channel, setChannel] = useState("telegram");
  const [target, setTarget] = useState("");
  const [botToken, setBotToken] = useState("");
  const [floorUsd, setFloorUsd] = useState("5");
  const [budgetId, setBudgetId] = useState<string>("");

  function refresh() {
    startTransition(() => router.refresh());
  }

  async function createBudget(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setOk(null);
    const res = await fetch("/api/budgets", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        name: budgetName,
        amountUsd: Number(budgetAmount),
        period: budgetPeriod,
        scope: "global",
      }),
    });
    const body = await res.json();
    if (!res.ok) {
      setError(body.error ?? "Failed to create budget");
      return;
    }
    setOk(`Budget “${body.budget.name}” created`);
    refresh();
  }

  async function createRule(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setOk(null);
    const payload: Record<string, unknown> = {
      kind: ruleKind,
      channel,
      target,
      enabled: true,
    };
    if (botToken) payload.botToken = botToken;
    if (ruleKind === "budget" && budgetId) {
      payload.budgetId = Number(budgetId);
    }
    if (ruleKind === "low_balance") {
      payload.configJson = { floorUsd: Number(floorUsd) };
    }
    if (ruleKind === "spike") {
      payload.configJson = { multiplier: 2, windowDays: 7 };
    }
    const res = await fetch("/api/alerts/rules", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(payload),
    });
    const body = await res.json();
    if (!res.ok) {
      setError(body.error ?? "Failed to create alert rule");
      return;
    }
    setBotToken("");
    setOk(`Alert rule #${body.rule.id} saved`);
    refresh();
  }

  async function runAlerts() {
    setError(null);
    setOk(null);
    const res = await fetch("/api/alerts/run", { method: "POST" });
    const body = await res.json();
    if (!res.ok) {
      setError(body.error ?? "Alert run failed");
      return;
    }
    setOk(
      `Alerts — checked ${body.checked}, sent ${body.sent}, skipped ${body.skipped}, failed ${body.failed}`,
    );
    refresh();
  }

  return (
    <section className="flex flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h2 className="font-display text-lg tracking-tight text-ink">
          Budgets & alerts
        </h2>
        <button
          type="button"
          onClick={runAlerts}
          disabled={pending}
          className="rounded-md bg-ink px-3 py-2 text-sm font-medium text-paper hover:bg-ink/90 disabled:opacity-40"
        >
          {pending ? "Running…" : "Run alert checks"}
        </button>
      </div>

      {error ? <p className="text-sm text-danger">{error}</p> : null}
      {ok ? <p className="text-sm text-accent-deep">{ok}</p> : null}

      <div className="grid gap-8 lg:grid-cols-2">
        <div className="flex flex-col gap-3">
          <h3 className="text-sm font-medium text-ink-muted">Budgets</h3>
          {budgets.length === 0 ? (
            <p className="text-sm text-ink-muted">No budgets yet.</p>
          ) : (
            <ul className="space-y-2 text-sm">
              {budgets.map((b) => (
                <li
                  key={b.id}
                  className="flex items-center justify-between gap-3 border-b border-ink/10 py-2"
                >
                  <div>
                    <div className="font-medium text-ink">{b.name}</div>
                    <div className="text-xs text-ink-muted">
                      {b.period} · {b.scope}
                      {b.scopeValue ? `=${b.scopeValue}` : ""} · {b.periodKey}
                      {!b.enabled ? " · disabled" : ""}
                    </div>
                  </div>
                  <div className="text-right font-mono text-xs tabular-nums">
                    <div>
                      {formatUsd(b.spentUsd)} / {formatUsd(b.amountUsd)}
                    </div>
                    <div className="text-ink-muted">{b.pct.toFixed(0)}%</div>
                  </div>
                </li>
              ))}
            </ul>
          )}

          <form onSubmit={createBudget} className="mt-2 flex flex-col gap-2">
            <input
              value={budgetName}
              onChange={(e) => setBudgetName(e.target.value)}
              placeholder="Name"
              className="rounded-md border border-ink/15 bg-paper px-3 py-2 text-sm outline-none focus:border-accent"
              required
            />
            <div className="flex gap-2">
              <input
                type="number"
                min={1}
                step="0.01"
                value={budgetAmount}
                onChange={(e) => setBudgetAmount(e.target.value)}
                placeholder="Amount USD"
                className="w-full rounded-md border border-ink/15 bg-paper px-3 py-2 text-sm outline-none focus:border-accent"
                required
              />
              <select
                value={budgetPeriod}
                onChange={(e) => setBudgetPeriod(e.target.value)}
                className="rounded-md border border-ink/15 bg-paper px-3 py-2 text-sm outline-none focus:border-accent"
              >
                <option value="monthly">monthly</option>
                <option value="weekly">weekly</option>
                <option value="daily">daily</option>
              </select>
            </div>
            <button
              type="submit"
              className="w-fit rounded-md border border-ink/20 px-3 py-2 text-sm font-medium hover:bg-ink/5"
            >
              Add budget
            </button>
          </form>
        </div>

        <div className="flex flex-col gap-3">
          <h3 className="text-sm font-medium text-ink-muted">Alert rules</h3>
          {rules.length === 0 ? (
            <p className="text-sm text-ink-muted">
              No rules yet. Telegram: create a bot via @BotFather, DM it once,
              then paste chat id + bot token.
            </p>
          ) : (
            <ul className="space-y-2 text-sm">
              {rules.map((r) => (
                <li
                  key={r.id}
                  className="border-b border-ink/10 py-2"
                >
                  <div className="font-medium text-ink">
                    {r.kind} → {r.channel}
                  </div>
                  <div className="text-xs text-ink-muted">
                    target {r.target}
                    {r.budgetId ? ` · budget #${r.budgetId}` : ""}
                    {r.hasBotToken ? " · bot token saved" : ""}
                    {!r.enabled ? " · disabled" : ""}
                  </div>
                </li>
              ))}
            </ul>
          )}

          <form onSubmit={createRule} className="mt-2 flex flex-col gap-2">
            <div className="flex gap-2">
              <select
                value={ruleKind}
                onChange={(e) => setRuleKind(e.target.value)}
                className="rounded-md border border-ink/15 bg-paper px-3 py-2 text-sm outline-none focus:border-accent"
              >
                <option value="budget">budget</option>
                <option value="low_balance">low_balance</option>
                <option value="spike">spike</option>
              </select>
              <select
                value={channel}
                onChange={(e) => setChannel(e.target.value)}
                className="rounded-md border border-ink/15 bg-paper px-3 py-2 text-sm outline-none focus:border-accent"
              >
                <option value="telegram">telegram</option>
                <option value="webhook">webhook</option>
                <option value="discord">discord</option>
              </select>
            </div>
            <input
              value={target}
              onChange={(e) => setTarget(e.target.value)}
              placeholder={
                channel === "telegram"
                  ? "Telegram chat id"
                  : "Webhook URL"
              }
              className="rounded-md border border-ink/15 bg-paper px-3 py-2 font-mono text-sm outline-none focus:border-accent"
              required
            />
            {channel === "telegram" ? (
              <input
                type="password"
                value={botToken}
                onChange={(e) => setBotToken(e.target.value)}
                placeholder="Bot token (or set TELEGRAM_BOT_TOKEN)"
                className="rounded-md border border-ink/15 bg-paper px-3 py-2 font-mono text-sm outline-none focus:border-accent"
              />
            ) : null}
            {ruleKind === "budget" && budgets.length > 0 ? (
              <select
                value={budgetId}
                onChange={(e) => setBudgetId(e.target.value)}
                className="rounded-md border border-ink/15 bg-paper px-3 py-2 text-sm outline-none focus:border-accent"
              >
                <option value="">All budgets</option>
                {budgets.map((b) => (
                  <option key={b.id} value={b.id}>
                    #{b.id} {b.name}
                  </option>
                ))}
              </select>
            ) : null}
            {ruleKind === "low_balance" ? (
              <input
                type="number"
                min={0}
                step="0.01"
                value={floorUsd}
                onChange={(e) => setFloorUsd(e.target.value)}
                placeholder="Floor USD"
                className="rounded-md border border-ink/15 bg-paper px-3 py-2 text-sm outline-none focus:border-accent"
              />
            ) : null}
            <button
              type="submit"
              className="w-fit rounded-md border border-ink/20 px-3 py-2 text-sm font-medium hover:bg-ink/5"
            >
              Add alert rule
            </button>
          </form>
        </div>
      </div>
    </section>
  );
}
