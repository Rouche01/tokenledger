"use client";

import { LoaderCircle, Play, Plus } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { formatUsd } from "@/lib/money";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";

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
    minCount?: unknown;
    windowHours?: unknown;
  };
};

export function BudgetsView({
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
  const [showBudgetForm, setShowBudgetForm] = useState(false);
  const [showRuleForm, setShowRuleForm] = useState(false);
  const [testingDraft, setTestingDraft] = useState(false);
  const [testingRuleId, setTestingRuleId] = useState<number | null>(null);

  const [budgetName, setBudgetName] = useState("Monthly global");
  const [budgetAmount, setBudgetAmount] = useState("50");
  const [budgetPeriod, setBudgetPeriod] = useState("monthly");

  const [ruleKind, setRuleKind] = useState("budget");
  const [channel, setChannel] = useState("telegram");
  const [target, setTarget] = useState("");
  const [botToken, setBotToken] = useState("");
  const [floorUsd, setFloorUsd] = useState("5");
  const [budgetId, setBudgetId] = useState("");
  const [minCount, setMinCount] = useState("3");
  const [windowHours, setWindowHours] = useState("24");

  const empty = budgets.length === 0 && rules.length === 0;

  function refresh() {
    startTransition(() => router.refresh());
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
    setShowBudgetForm(false);
    setOk(`Budget “${body.budget.name}” created`);
    refresh();
  }

  async function sendTest(payload: Record<string, unknown>) {
    setError(null);
    setOk(null);
    const res = await fetch("/api/alerts/test", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(payload),
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) {
      setError(body.error ?? "Test alert failed");
      return false;
    }
    setOk(`Test alert sent via ${body.channel ?? "channel"}`);
    return true;
  }

  async function sendDraftTest() {
    if (!target.trim()) {
      setError("Enter a channel target before sending a test");
      return;
    }
    setTestingDraft(true);
    try {
      const payload: Record<string, unknown> = {
        channel,
        target: target.trim(),
        kind: ruleKind,
      };
      if (botToken) payload.botToken = botToken;
      await sendTest(payload);
    } finally {
      setTestingDraft(false);
    }
  }

  async function sendSavedRuleTest(ruleId: number) {
    setTestingRuleId(ruleId);
    try {
      await sendTest({ ruleId });
    } finally {
      setTestingRuleId(null);
    }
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
    if (ruleKind === "provider_error") {
      payload.configJson = {
        minCount: Number(minCount) || 3,
        windowHours: Number(windowHours) || 24,
      };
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
    setShowRuleForm(false);
    setOk(`Alert rule #${body.rule.id} saved`);
    refresh();
  }

  async function toggleBudget(id: number, enabled: boolean) {
    await fetch("/api/budgets", {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ id, enabled }),
    });
    refresh();
  }

  async function deleteBudget(id: number) {
    await fetch(`/api/budgets?id=${id}`, { method: "DELETE" });
    refresh();
  }

  async function toggleRule(id: number, enabled: boolean) {
    await fetch("/api/alerts/rules", {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ id, enabled }),
    });
    refresh();
  }

  async function deleteRule(id: number) {
    await fetch(`/api/alerts/rules?id=${id}`, { method: "DELETE" });
    refresh();
  }

  return (
    <div className="flex flex-col gap-8">
      <section className="flex items-start justify-between gap-6">
        <div className="min-w-0">
          <div className="flex items-center gap-3">
            <h1 className="whitespace-nowrap text-3xl font-semibold tracking-tight">
              Budgets & alerts
            </h1>
            <Badge variant="outline">Local-first</Badge>
          </div>
          <p className="mt-2 text-base text-muted-foreground">
            Thresholds stay local · Telegram or webhook delivers the ping
          </p>
        </div>
        <div className="flex shrink-0 flex-wrap items-center gap-2">
          <Button
            variant="outline"
            className="h-9"
            onClick={runAlerts}
            disabled={pending}
          >
            {pending ? (
              <LoaderCircle className="size-4 animate-spin" />
            ) : (
              <Play className="size-4" />
            )}
            {pending ? "Running…" : "Run alert checks"}
          </Button>
          <Button
            variant="secondary"
            className="h-9"
            onClick={() => setShowBudgetForm(true)}
          >
            <Plus className="size-4" />
            Add budget
          </Button>
          <Button
            variant="secondary"
            className="h-9"
            onClick={() => setShowRuleForm(true)}
          >
            <Plus className="size-4" />
            Add alert rule
          </Button>
        </div>
      </section>

      {error ? <p className="text-sm text-destructive">{error}</p> : null}
      {ok ? <p className="text-sm text-primary">{ok}</p> : null}

      {showBudgetForm ? (
        <form
          onSubmit={createBudget}
          className="flex max-w-lg flex-col gap-3 rounded-lg border border-border bg-card p-5"
        >
          <h3 className="font-semibold">Add budget</h3>
          <Input
            value={budgetName}
            onChange={(e) => setBudgetName(e.target.value)}
            placeholder="Name"
            required
          />
          <div className="flex gap-2">
            <Input
              type="number"
              min={1}
              step="0.01"
              value={budgetAmount}
              onChange={(e) => setBudgetAmount(e.target.value)}
              required
            />
            <select
              value={budgetPeriod}
              onChange={(e) => setBudgetPeriod(e.target.value)}
              className="h-9 rounded-md border border-border bg-background px-3 text-sm"
            >
              <option value="monthly">monthly</option>
              <option value="weekly">weekly</option>
              <option value="daily">daily</option>
            </select>
          </div>
          <div className="flex gap-2">
            <Button type="submit">Save budget</Button>
            <Button
              type="button"
              variant="outline"
              onClick={() => setShowBudgetForm(false)}
            >
              Cancel
            </Button>
          </div>
        </form>
      ) : null}

      {showRuleForm ? (
        <form
          onSubmit={createRule}
          className="flex max-w-lg flex-col gap-3 rounded-lg border border-border bg-card p-5"
        >
          <h3 className="font-semibold">Add alert rule</h3>
          <div className="flex gap-2">
            <select
              value={ruleKind}
              onChange={(e) => setRuleKind(e.target.value)}
              className="h-9 rounded-md border border-border bg-background px-3 text-sm"
            >
              <option value="budget">budget</option>
              <option value="low_balance">low_balance</option>
              <option value="spike">spike</option>
              <option value="provider_error">provider_error</option>
            </select>
            <select
              value={channel}
              onChange={(e) => setChannel(e.target.value)}
              className="h-9 rounded-md border border-border bg-background px-3 text-sm"
            >
              <option value="telegram">telegram</option>
              <option value="webhook">webhook</option>
              <option value="discord">discord</option>
            </select>
          </div>
          <Input
            value={target}
            onChange={(e) => setTarget(e.target.value)}
            placeholder={
              channel === "telegram" ? "Telegram chat id" : "Webhook URL"
            }
            className="font-mono"
            required
          />
          {channel === "telegram" ? (
            <Input
              type="password"
              value={botToken}
              onChange={(e) => setBotToken(e.target.value)}
              placeholder="Bot token (or set TELEGRAM_BOT_TOKEN)"
              className="font-mono"
            />
          ) : null}
          {ruleKind === "budget" && budgets.length > 0 ? (
            <select
              value={budgetId}
              onChange={(e) => setBudgetId(e.target.value)}
              className="h-9 rounded-md border border-border bg-background px-3 text-sm"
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
            <Input
              type="number"
              min={0}
              step="0.01"
              value={floorUsd}
              onChange={(e) => setFloorUsd(e.target.value)}
              placeholder="Floor USD"
            />
          ) : null}
          {ruleKind === "provider_error" ? (
            <div className="flex gap-2">
              <Input
                type="number"
                min={1}
                step="1"
                value={minCount}
                onChange={(e) => setMinCount(e.target.value)}
                placeholder="Min count"
                aria-label="Minimum error count"
              />
              <Input
                type="number"
                min={1}
                step="1"
                value={windowHours}
                onChange={(e) => setWindowHours(e.target.value)}
                placeholder="Window hours"
                aria-label="Window hours"
              />
            </div>
          ) : null}
          {ruleKind === "provider_error" ? (
            <p className="text-xs text-muted-foreground">
              Fires when the same provider + model + error code hits at least
              this many times in the window (default 3 / 24h).
            </p>
          ) : null}
          <div className="flex flex-wrap gap-2">
            <Button type="submit">Save rule</Button>
            <Button
              type="button"
              variant="outline"
              disabled={testingDraft || !target.trim()}
              onClick={() => void sendDraftTest()}
            >
              {testingDraft ? "Sending…" : "Send test"}
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={() => setShowRuleForm(false)}
            >
              Cancel
            </Button>
          </div>
          <p className="text-xs text-muted-foreground">
            Send test checks this channel now. It does not save the rule or
            count as a real alert.
          </p>
        </form>
      ) : null}

      {empty && !showBudgetForm && !showRuleForm ? (
        <EmptyState
          onAddBudget={() => setShowBudgetForm(true)}
          onAddRule={() => setShowRuleForm(true)}
        />
      ) : (
        <>
          <section className="grid gap-6 lg:grid-cols-2">
            <div className="flex flex-col gap-4">
              <div>
                <h2 className="text-lg font-semibold">Budgets</h2>
                <p className="mt-1 text-sm text-muted-foreground">
                  Spend vs cap for this period
                </p>
              </div>
              <div className="flex flex-col rounded-lg border border-border bg-card">
                {budgets.length === 0 ? (
                  <p className="p-5 text-sm text-muted-foreground">
                    No budgets yet.
                  </p>
                ) : (
                  budgets.map((b, i) => (
                    <div
                      key={b.id}
                      className={`flex flex-col gap-4 p-5 ${i < budgets.length - 1 ? "border-b border-border" : ""}`}
                    >
                      <div className="flex flex-col gap-3">
                        <div>
                          <div className="flex flex-col items-start gap-1">
                            <span className="font-medium">{b.name}</span>
                            <Badge variant="outline">
                              {b.period} · {b.scope}
                              {b.scopeValue ? `=${b.scopeValue}` : ""}
                            </Badge>
                          </div>
                          <p className="mt-1 text-sm text-muted-foreground">
                            period {b.periodKey}
                          </p>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-sm tabular-nums">
                            {formatUsd(b.spentUsd)} / {formatUsd(b.amountUsd)}
                          </span>
                          <Switch
                            checked={b.enabled}
                            onCheckedChange={(v) => toggleBudget(b.id, v)}
                          />
                        </div>
                      </div>
                      <div className="flex items-center gap-3">
                        <div className="h-1.5 flex-1 rounded-full bg-muted">
                          <div
                            className="h-1.5 rounded-full bg-primary"
                            style={{
                              width: `${Math.min(100, Math.max(0, b.pct))}%`,
                            }}
                          />
                        </div>
                        <span className="font-mono text-xs tabular-nums text-muted-foreground">
                          {b.pct.toFixed(0)}%
                        </span>
                      </div>
                      <div className="flex items-center justify-between">
                        <span className="text-xs text-muted-foreground">
                          {b.enabled ? "Enabled" : "Disabled"}
                        </span>
                        <div className="flex gap-3 text-xs">
                          <button
                            type="button"
                            className="text-muted-foreground hover:text-destructive"
                            onClick={() => deleteBudget(b.id)}
                          >
                            Delete
                          </button>
                        </div>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>

            <div className="flex flex-col gap-4">
              <div>
                <h2 className="text-lg font-semibold">Alert rules</h2>
                <p className="mt-1 text-sm text-muted-foreground">
                  Rules fire on check · deliveries are deduped
                </p>
              </div>
              <div className="flex flex-col rounded-lg border border-border bg-card">
                {rules.length === 0 ? (
                  <p className="p-5 text-sm text-muted-foreground">
                    No rules yet.
                  </p>
                ) : (
                  rules.map((r, i) => (
                    <div
                      key={r.id}
                      className={`flex items-center justify-between gap-4 p-5 ${i < rules.length - 1 ? "border-b border-border" : ""}`}
                    >
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <Badge>{r.kind}</Badge>
                          <span className="text-sm">{r.channel}</span>
                          <span className="text-sm text-muted-foreground">
                            {maskTarget(r)}
                          </span>
                        </div>
                        <p className="mt-2 text-sm">
                          {r.budgetId
                            ? `budget #${r.budgetId}`
                            : r.kind === "low_balance"
                              ? "OpenRouter"
                              : r.kind === "provider_error"
                                ? `≥${Number(r.config.minCount) || 3} errors / ${Number(r.config.windowHours) || 24}h`
                                : r.channel}
                        </p>
                        <p className="mt-1 text-xs text-muted-foreground">
                          {r.enabled ? "Enabled" : "Muted"}
                          {r.hasBotToken ? " · bot token saved" : ""}
                        </p>
                      </div>
                      <div className="flex items-center gap-3">
                        <Switch
                          checked={r.enabled}
                          onCheckedChange={(v) => toggleRule(r.id, v)}
                        />
                        <button
                          type="button"
                          className="text-xs text-muted-foreground hover:text-foreground disabled:opacity-40"
                          disabled={testingRuleId === r.id}
                          onClick={() => void sendSavedRuleTest(r.id)}
                        >
                          {testingRuleId === r.id ? "Sending…" : "Send test"}
                        </button>
                        <button
                          type="button"
                          className="text-xs text-muted-foreground hover:text-destructive"
                          onClick={() => deleteRule(r.id)}
                        >
                          Delete
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </section>

          <section className="flex flex-col gap-4">
            <h2 className="text-lg font-semibold">Recent deliveries</h2>
            <div className="overflow-hidden rounded-lg border border-border bg-card">
              <p className="px-5 py-4 text-sm text-muted-foreground">
                Delivery history appears after you run alert checks. Scheduled
                cron:tick /api/cron/sync runs sync then alerts; the button above
                runs checks now.
              </p>
            </div>
            <p className="text-xs text-muted-foreground">
              Motion stays quiet: checks run locally and deliveries remain
              deduped.
            </p>
          </section>
        </>
      )}
    </div>
  );
}

function EmptyState({
  onAddBudget,
  onAddRule,
}: {
  onAddBudget: () => void;
  onAddRule: () => void;
}) {
  return (
    <>
      <section className="flex min-h-80 flex-col items-center gap-5 rounded-lg border border-border bg-card px-8 py-12">
        <div className="flex max-w-lg flex-col items-center gap-2 text-center">
          <h2 className="text-lg font-semibold">
            No budgets or alert rules yet
          </h2>
          <p className="text-sm leading-6 text-muted-foreground">
            Set a monthly cap, then route pings to Telegram when you cross
            thresholds or prepaid balance runs low.
          </p>
        </div>
        <div className="flex flex-row items-center gap-2">
          <Button onClick={onAddBudget}>Add budget</Button>
          <Button variant="outline" onClick={onAddRule}>
            Add alert rule
          </Button>
        </div>
      </section>
      <p className="text-sm text-muted-foreground">
        Create a bot via @BotFather, DM it once, then paste chat id + bot token.
      </p>
      <p className="font-mono text-xs text-muted-foreground">
        budget · low_balance · spike
      </p>
      <footer className="border-t border-border pt-6 text-sm text-muted-foreground">
        Budgets evaluate local data only; they never block API calls.
      </footer>
    </>
  );
}

function maskTarget(r: RuleRow): string {
  if (r.kind === "low_balance" && r.config.floorUsd != null) {
    return `floor $${Number(r.config.floorUsd).toFixed(2)}`;
  }
  if (r.kind === "spike") {
    const m = Number(r.config.multiplier ?? 2);
    const d = Number(r.config.windowDays ?? 7);
    return `${m}× over ${d}d avg`;
  }
  if (r.channel === "telegram" && r.target.length > 4) {
    return `chat ···${r.target.slice(-4)}`;
  }
  return r.target.length > 28 ? `${r.target.slice(0, 28)}…` : r.target;
}
