import { Suspense } from "react";

import { budgetStatus } from "@/lib/alerts/budgets";
import { listAlertRulesPublic } from "@/lib/alerts/rules";
import {
  getDailySpend,
  getFilterOptions,
  getLatestBalances,
  getOverviewMetrics,
  getProjectFilterAttribution,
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
    projectFilterAttribution,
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
    getProjectFilterAttribution(filters),
  ]);

  const bySlug = (slug: string) =>
    balances.filter((b) => b.slug === slug && b.hasKey);
  const openrouterKeys = bySlug("openrouter");
  const openaiKeys = bySlug("openai");
  const anthropicKeys = bySlug("anthropic");
  const geminiKeys = bySlug("gemini");
  const openrouterBalanceSum = openrouterKeys.reduce(
    (sum, b) => sum + (b.balanceUsd ?? 0),
    0,
  );
  const openrouterHasBalance = openrouterKeys.some((b) => b.balanceUsd != null);
  const maxProvider = Math.max(...byProvider.map((r) => r.total), 0);
  const maxProject = Math.max(...byProject.map((r) => r.total), 0);
  const maxModel = Math.max(...byModel.map((r) => r.total), 0);

  return (
    <div className="flex flex-col gap-10">
      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat
          label="Month to date"
          value={formatUsd(overview.mtdSpend)}
          hint={`${overview.mtdEvents} events · all sources`}
        />
        <Stat
          label="7-day burn / day"
          value={formatUsdCompact(overview.burnPerDay)}
          hint={`${formatUsd(overview.weekSpend)} last 7d · wallet`}
        />
        <Stat
          label="Projected month"
          value={formatUsd(overview.projectedMonth)}
          hint="from 7-day pace · wallet"
        />
        <Stat
          label="OpenRouter balance"
          value={
            openrouterHasBalance ? formatUsd(openrouterBalanceSum) : formatUsd(null)
          }
          hint={
            openrouterKeys.length > 1
              ? `${openrouterKeys.length} keys · prepaid`
              : openrouterKeys[0]?.observedAt
                ? `as of ${openrouterKeys[0].observedAt.toISOString().slice(0, 16)}Z · prepaid`
                : "not synced yet · prepaid"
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
              {balances
                .filter((b) => b.hasKey)
                .map((b) => (
                  <li
                    key={b.providerId}
                    className="flex items-center justify-between gap-3 border-b border-ink/10 py-2"
                  >
                    <div>
                      <div className="font-medium text-ink">
                        {b.displayName}
                        {b.keyLabel ? (
                          <span className="ml-2 font-mono text-xs font-normal text-ink-muted">
                            {b.keyLabel}
                          </span>
                        ) : null}
                      </div>
                      <div className="text-xs text-ink-muted">
                        key saved
                        {b.lastSyncMeta?.usedKeyDailyFallback
                          ? " · daily rollup (need management key for models)"
                          : b.lastSyncMeta?.isManagementKey
                            ? " · management key"
                            : null}
                        {b.lastSyncError
                          ? ` · error: ${b.lastSyncError}`
                          : null}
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
            <ProviderKeysSection
              title="OpenRouter"
              connections={openrouterKeys}
              hint="Requires Admin-style or management key for richest sync."
              syncAll={
                openrouterKeys.length > 0 ? (
                  <SyncOpenRouterButton />
                ) : undefined
              }
              renderSync={(id) => <SyncOpenRouterButton providerId={id} />}
              renderReplace={(c) => (
                <ConnectOpenRouterForm
                  mode="replace"
                  defaultKeyLabel={c.keyLabel || c.defaultProject}
                  lockKeyLabel
                />
              )}
              renderAdd={() => (
                <ConnectOpenRouterForm
                  mode={openrouterKeys.length ? "add" : "connect"}
                  defaultKeyLabel={
                    openrouterKeys.length ? "stylens" : "jobsync"
                  }
                />
              )}
            />
            <ProviderKeysSection
              title="OpenAI"
              connections={openaiKeys}
              hint="Requires an Admin API key with usage/cost read (not a project key)."
              syncAll={
                openaiKeys.length > 0 ? (
                  <SyncProviderButton slug="openai" label="OpenAI" />
                ) : undefined
              }
              renderSync={(id) => (
                <SyncProviderButton
                  slug="openai"
                  label="OpenAI"
                  providerId={id}
                />
              )}
              renderReplace={(c) => (
                <ConnectProviderForm
                  slug="openai"
                  label="OpenAI Admin"
                  placeholder="sk-admin-…"
                  mode="replace"
                  defaultKeyLabel={c.keyLabel || c.defaultProject}
                  lockKeyLabel
                />
              )}
              renderAdd={() => (
                <ConnectProviderForm
                  slug="openai"
                  label="OpenAI Admin"
                  placeholder="sk-admin-…"
                  hint="Requires an Admin API key with usage/cost read (not a project key)."
                  mode={openaiKeys.length ? "add" : "connect"}
                  defaultKeyLabel={openaiKeys.length ? "stylens" : "jobsync"}
                />
              )}
            />
            <ProviderKeysSection
              title="Anthropic"
              connections={anthropicKeys}
              hint="Requires an Admin API key (sk-ant-admin…). Individual Console accounts need an org first."
              syncAll={
                anthropicKeys.length > 0 ? (
                  <SyncProviderButton slug="anthropic" label="Anthropic" />
                ) : undefined
              }
              renderSync={(id) => (
                <SyncProviderButton
                  slug="anthropic"
                  label="Anthropic"
                  providerId={id}
                />
              )}
              renderReplace={(c) => (
                <ConnectProviderForm
                  slug="anthropic"
                  label="Anthropic Admin"
                  placeholder="sk-ant-admin01-…"
                  mode="replace"
                  defaultKeyLabel={c.keyLabel || c.defaultProject}
                  lockKeyLabel
                />
              )}
              renderAdd={() => (
                <ConnectProviderForm
                  slug="anthropic"
                  label="Anthropic Admin"
                  placeholder="sk-ant-admin01-…"
                  hint="Requires an Admin API key (sk-ant-admin…). Individual Console accounts need an org first."
                  mode={anthropicKeys.length ? "add" : "connect"}
                  defaultKeyLabel={
                    anthropicKeys.length ? "jobsync" : "stylens"
                  }
                />
              )}
            />
            <ProviderKeysSection
              title="Gemini"
              connections={geminiKeys}
              hint="Stores key for tagging; Gemini has no usage API — sync only verifies the key. Spend via ingest or Cloud Billing later."
              syncAll={
                geminiKeys.length > 0 ? (
                  <SyncProviderButton slug="gemini" label="Gemini" />
                ) : undefined
              }
              renderSync={(id) => (
                <SyncProviderButton
                  slug="gemini"
                  label="Gemini"
                  providerId={id}
                />
              )}
              renderReplace={(c) => (
                <ConnectProviderForm
                  slug="gemini"
                  label="Gemini"
                  placeholder="AIza…"
                  mode="replace"
                  defaultKeyLabel={c.keyLabel || c.defaultProject}
                  lockKeyLabel
                />
              )}
              renderAdd={() => (
                <ConnectProviderForm
                  slug="gemini"
                  label="Gemini"
                  placeholder="AIza…"
                  hint="Stores key for tagging; Gemini has no usage API — sync only verifies the key."
                  mode={geminiKeys.length ? "add" : "connect"}
                  defaultKeyLabel={geminiKeys.length ? "stylens" : "jobsync"}
                />
              )}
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
        {projectFilterAttribution ? (
          <p className="text-xs text-ink-muted">
            Project filter ·{" "}
            {projectFilterAttribution === "ingest"
              ? "showing ingest rows (provider sync excluded for this project)"
              : "showing sync fallback (no ingest for this project yet)"}
          </p>
        ) : (
          <p className="text-xs text-ink-muted">
            By project uses hybrid attribution: ingest when present, else
            provider sync — never both in one total. MTD / burn stay all-sources.
          </p>
        )}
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
              meta:
                r.attribution === "sync_fallback" ? "sync" : "ingest",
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

type ConnRow = Awaited<ReturnType<typeof getLatestBalances>>[number];

function ProviderKeysSection({
  title,
  connections,
  hint,
  syncAll,
  renderSync,
  renderReplace,
  renderAdd,
}: {
  title: string;
  connections: ConnRow[];
  hint?: string;
  syncAll?: React.ReactNode;
  renderSync: (providerId: number) => React.ReactNode;
  renderReplace: (c: ConnRow) => React.ReactNode;
  renderAdd: () => React.ReactNode;
}) {
  const connected = connections.length > 0;
  return (
    <div className="flex flex-col gap-3 border-t border-ink/10 pt-4 first:border-t-0 first:pt-0">
      <div className="flex items-baseline justify-between gap-2">
        <h3 className="text-sm font-medium text-ink">{title}</h3>
        <span className="text-xs text-ink-muted">
          {connected
            ? `${connections.length} key${connections.length === 1 ? "" : "s"}`
            : "not connected"}
        </span>
      </div>
      {hint && !connected ? (
        <p className="text-sm text-ink-muted">{hint}</p>
      ) : null}
      {connected && connections.length > 1 ? syncAll : null}
      {connections.map((c) => (
        <div
          key={c.providerId}
          className="flex flex-col gap-2 rounded-md border border-ink/8 bg-paper/40 px-3 py-3"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-sm">
              <span className="font-medium text-ink">
                {c.keyLabel || "default"}
              </span>
              {c.lastSyncMeta?.usedKeyDailyFallback ? (
                <span className="ml-2 text-xs text-ink-muted">
                  daily rollup
                </span>
              ) : null}
              {c.lastSyncError ? (
                <span className="ml-2 text-xs text-danger">
                  {c.lastSyncError}
                </span>
              ) : null}
            </div>
            {renderSync(c.providerId)}
          </div>
          {renderReplace(c)}
        </div>
      ))}
      {renderAdd()}
    </div>
  );
}

function Breakdown({
  title,
  rows,
  max,
}: {
  title: string;
  rows: { label: string; value: number; meta?: string }[];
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
            <MoneyBar
              key={r.label}
              label={r.meta ? `${r.label} · ${r.meta}` : r.label}
              value={r.value}
              max={max}
            />
          ))}
        </div>
      )}
    </div>
  );
}
