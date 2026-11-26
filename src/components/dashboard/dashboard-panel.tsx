import { Suspense } from "react";

import { budgetStatus } from "@/lib/alerts/budgets";
import { listAlertRulesPublic } from "@/lib/alerts/rules";
import {
  getDailySpend,
  getFilterOptions,
  getLatestBalances,
  getOverviewMetrics,
  getRecentEvents,
  getSpendByModel,
  getSpendByProject,
  getSpendByProvider,
} from "@/lib/analytics/spend";
import { formatUsd, formatUsdCompact } from "@/lib/money";

import { BudgetsAlertsPanel } from "./budgets-alerts-panel";
import { ConnectOpenRouterForm } from "./connect-openrouter-form";
import { ConnectProviderForm } from "./connect-provider-form";
import { DailyChart } from "./daily-chart";
import { ExploreFilters } from "./explore-filters";
import { MoneyBar } from "./money-bar";
import { SyncOpenRouterButton } from "./sync-openrouter-button";
import { SyncProviderButton } from "./sync-provider-button";

export async function DashboardPanel({
  searchParams,
}: {
  searchParams: Promise<{ provider?: string; project?: string; model?: string }>;
}) {
  const sp = await searchParams;
  const filters = {
    provider: sp.provider || undefined,
    project: sp.project || undefined,
    model: sp.model || undefined,
  };

  const [
    overview,
    byProvider,
    byProject,
    byModel,
    daily,
    balances,
    options,
    recent,
    budgetRows,
    alertRules,
  ] = await Promise.all([
    getOverviewMetrics(),
    getSpendByProvider(filters),
    getSpendByProject(filters),
    getSpendByModel(filters),
    getDailySpend(filters, 30),
    getLatestBalances(),
    getFilterOptions(),
    getRecentEvents(20, filters),
    Promise.resolve(budgetStatus()),
    Promise.resolve(listAlertRulesPublic()),
  ]);

  const openrouter = balances.find((b) => b.slug === "openrouter");
  const openai = balances.find((b) => b.slug === "openai");
  const anthropic = balances.find((b) => b.slug === "anthropic");
  const gemini = balances.find((b) => b.slug === "gemini");
  const maxProvider = Math.max(...byProvider.map((r) => r.total), 0);
  const maxProject = Math.max(...byProject.map((r) => r.total), 0);
  const maxModel = Math.max(...byModel.map((r) => r.total), 0);

  return (
    <div className="flex flex-col gap-10">
      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat
          label="Month to date"
          value={formatUsd(overview.mtdSpend)}
          hint={`${overview.mtdEvents} events`}
        />
        <Stat
          label="7-day burn / day"
          value={formatUsdCompact(overview.burnPerDay)}
          hint={`${formatUsd(overview.weekSpend)} last 7d`}
        />
        <Stat
          label="Projected month"
          value={formatUsd(overview.projectedMonth)}
          hint="from 7-day pace"
        />
        <Stat
          label="OpenRouter balance"
          value={formatUsd(openrouter?.balanceUsd)}
          hint={
            openrouter?.observedAt
              ? `as of ${openrouter.observedAt.toISOString().slice(0, 16)}Z`
              : "not synced yet"
          }
        />
      </section>

      <section className="grid gap-8 lg:grid-cols-[1.4fr_1fr]">
        <div className="flex flex-col gap-3">
          <SectionTitle>Last 30 days</SectionTitle>
          <DailyChart series={daily} />
        </div>
        <div className="flex flex-col gap-4">
          <SectionTitle>Connections</SectionTitle>
          {balances.length === 0 ? (
            <p className="text-sm text-ink-muted">No providers connected yet.</p>
          ) : (
            <ul className="space-y-2 text-sm">
              {balances.map((b) => (
                <li
                  key={b.providerId}
                  className="flex items-center justify-between gap-3 border-b border-ink/10 py-2"
                >
                  <div>
                    <div className="font-medium text-ink">{b.displayName}</div>
                    <div className="text-xs text-ink-muted">
                      {b.hasKey ? "key saved" : "no key"}
                      {b.lastSyncMeta?.usedKeyDailyFallback
                        ? " · daily rollup (need management key for models)"
                        : b.lastSyncMeta?.isManagementKey
                          ? " · management key"
                          : null}
                      {b.lastSyncError ? ` · error: ${b.lastSyncError}` : null}
                    </div>
                  </div>
                  <div className="font-mono text-xs tabular-nums">
                    {formatUsd(b.balanceUsd)}
                  </div>
                </li>
              ))}
            </ul>
          )}
          <div className="flex flex-col gap-6">
            <ProviderConnection
              title="OpenRouter"
              connected={Boolean(openrouter?.hasKey)}
              sync={
                openrouter?.hasKey ? <SyncOpenRouterButton /> : undefined
              }
              connect={
                openrouter?.hasKey ? (
                  <ConnectOpenRouterForm
                    mode="replace"
                    defaultProject={openrouter.defaultProject}
                  />
                ) : (
                  <ConnectOpenRouterForm />
                )
              }
              note={
                openrouter?.lastSyncMeta?.usedKeyDailyFallback
                  ? "Daily rollup only — use an OpenRouter management key for per-model activity."
                  : undefined
              }
            />
            <ProviderConnection
              title="OpenAI"
              connected={Boolean(openai?.hasKey)}
              sync={
                openai?.hasKey ? (
                  <SyncProviderButton slug="openai" label="OpenAI" />
                ) : undefined
              }
              connect={
                <ConnectProviderForm
                  slug="openai"
                  label="OpenAI Admin"
                  placeholder="sk-admin-…"
                  hint="Requires an Admin API key with usage/cost read (not a project key)."
                  mode={openai?.hasKey ? "replace" : "connect"}
                  defaultProject={openai?.defaultProject ?? "jobsync"}
                />
              }
            />
            <ProviderConnection
              title="Anthropic"
              connected={Boolean(anthropic?.hasKey)}
              sync={
                anthropic?.hasKey ? (
                  <SyncProviderButton slug="anthropic" label="Anthropic" />
                ) : undefined
              }
              connect={
                <ConnectProviderForm
                  slug="anthropic"
                  label="Anthropic Admin"
                  placeholder="sk-ant-admin01-…"
                  hint="Requires an Admin API key (sk-ant-admin…). Individual Console accounts need an org first."
                  mode={anthropic?.hasKey ? "replace" : "connect"}
                  defaultProject={anthropic?.defaultProject ?? "stylens"}
                />
              }
            />
            <ProviderConnection
              title="Gemini"
              connected={Boolean(gemini?.hasKey)}
              sync={
                gemini?.hasKey ? (
                  <SyncProviderButton slug="gemini" label="Gemini" />
                ) : undefined
              }
              connect={
                <ConnectProviderForm
                  slug="gemini"
                  label="Gemini"
                  placeholder="AIza…"
                  hint="Stores key for tagging; Gemini has no usage API — sync only verifies the key. Spend via ingest or Cloud Billing later."
                  mode={gemini?.hasKey ? "replace" : "connect"}
                  defaultProject={gemini?.defaultProject ?? "jobsync"}
                />
              }
            />
          </div>
        </div>
      </section>

      <section className="flex flex-col gap-4">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <SectionTitle>Explore</SectionTitle>
          <Suspense fallback={<p className="text-sm text-ink-muted">Loading filters…</p>}>
            <ExploreFilters
              providers={options.providers}
              projects={options.projects}
              models={options.models}
            />
          </Suspense>
        </div>
        <div className="grid gap-8 lg:grid-cols-3">
          <Breakdown
            title="By provider"
            rows={byProvider.map((r) => ({
              label: r.provider,
              value: r.total,
            }))}
            max={maxProvider}
          />
          <Breakdown
            title="By project"
            rows={byProject.map((r) => ({
              label: r.project,
              value: r.total,
            }))}
            max={maxProject}
          />
          <Breakdown
            title="By model"
            rows={byModel.map((r) => ({
              label: r.model,
              value: r.total,
            }))}
            max={maxModel}
          />
        </div>
      </section>

      <BudgetsAlertsPanel budgets={budgetRows} rules={alertRules} />

      <section className="flex flex-col gap-3">
        <SectionTitle>Recent events</SectionTitle>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[40rem] border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-ink/15 text-xs uppercase tracking-wide text-ink-muted">
                <th className="py-2 pr-3 font-medium">When</th>
                <th className="py-2 pr-3 font-medium">Provider</th>
                <th className="py-2 pr-3 font-medium">Model</th>
                <th className="py-2 pr-3 font-medium">Project</th>
                <th className="py-2 font-medium text-right">Cost</th>
              </tr>
            </thead>
            <tbody>
              {recent.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-6 text-ink-muted">
                    No usage yet — connect OpenRouter and sync.
                  </td>
                </tr>
              ) : (
                recent.map((e) => (
                  <tr key={e.id} className="border-b border-ink/8">
                    <td className="py-2 pr-3 font-mono text-xs tabular-nums text-ink-muted">
                      {e.occurredAt.toISOString().slice(0, 10)}
                    </td>
                    <td className="py-2 pr-3">{e.provider}</td>
                    <td className="max-w-[14rem] truncate py-2 pr-3 font-mono text-xs">
                      {e.model ?? "—"}
                    </td>
                    <td className="py-2 pr-3 text-ink-muted">
                      {e.tagProject ?? "—"}
                    </td>
                    <td className="py-2 text-right font-mono text-xs tabular-nums">
                      {formatUsdCompact(e.costUsd)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

function Stat({
  label,
  value,
  hint,
}: {
  label: string;
  value: string;
  hint: string;
}) {
  return (
    <div className="rounded-lg border border-ink/10 bg-paper/70 px-4 py-3">
      <div className="text-xs font-medium tracking-wide text-ink-muted uppercase">
        {label}
      </div>
      <div className="mt-1 font-display text-2xl tracking-tight text-ink">
        {value}
      </div>
      <div className="mt-1 text-xs text-ink-muted">{hint}</div>
    </div>
  );
}

function SectionTitle({ children }: { children: React.ReactNode }) {
  return (
    <h2 className="font-display text-lg tracking-tight text-ink">{children}</h2>
  );
}

function ProviderConnection({
  title,
  connected,
  sync,
  connect,
  note,
}: {
  title: string;
  connected: boolean;
  sync?: React.ReactNode;
  connect: React.ReactNode;
  note?: string;
}) {
  return (
    <div className="flex flex-col gap-3 border-t border-ink/10 pt-4 first:border-t-0 first:pt-0">
      <div className="flex items-baseline justify-between gap-2">
        <h3 className="text-sm font-medium text-ink">{title}</h3>
        <span className="text-xs text-ink-muted">
          {connected ? "connected" : "not connected"}
        </span>
      </div>
      {note ? <p className="text-sm text-ink-muted">{note}</p> : null}
      {sync}
      {connect}
    </div>
  );
}

function Breakdown({
  title,
  rows,
  max,
}: {
  title: string;
  rows: { label: string; value: number }[];
  max: number;
}) {
  return (
    <div className="flex flex-col gap-3">
      <h3 className="text-sm font-medium text-ink-muted">{title}</h3>
      {rows.length === 0 ? (
        <p className="text-sm text-ink-muted">No data</p>
      ) : (
        <div className="flex flex-col gap-2">
          {rows.map((r) => (
            <MoneyBar key={r.label} label={r.label} value={r.value} max={max} />
          ))}
        </div>
      )}
    </div>
  );
}
