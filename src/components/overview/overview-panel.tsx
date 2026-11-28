import Link from "next/link";
import { Wallet } from "lucide-react";
import { connection } from "next/server";
import { Suspense } from "react";

import {
  getRecentActivity,
  type ActivityGroupBy,
} from "@/lib/analytics/activity-rollup";
import {
  getDailySpend,
  getFilterOptions,
  getLatestBalances,
  getOverviewMetrics,
  getProjectFilterAttribution,
  getSpendByModel,
  getSpendByProject,
  getSpendByProvider,
} from "@/lib/analytics/spend";
import { parseMonthParam } from "@/lib/dates";
import { formatUsd, formatUsdCompact } from "@/lib/money";

import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";

import { DailyChart } from "./daily-chart";
import { ExploreFilters } from "./explore-filters";
import { RecentActivity } from "./recent-activity";
import { RelativeSync } from "./relative-sync";
import { SpendBar } from "./spend-bar";

function parseGroupBy(value: string | undefined): ActivityGroupBy {
  if (value === "model" || value === "raw" || value === "model-day") return value;
  return "model-day";
}

export async function OverviewPanel({
  searchParams,
}: {
  searchParams: Promise<{
    provider?: string;
    project?: string;
    model?: string;
    groupBy?: string;
    month?: string;
  }>;
}) {
  const sp = await searchParams;
  await connection();
  const period = parseMonthParam(sp.month);
  const filters = {
    provider: sp.provider || undefined,
    project: sp.project || undefined,
    model: sp.model || undefined,
    from: period.from,
    to: period.to,
  };
  const groupBy = parseGroupBy(sp.groupBy);

  const [
    overview,
    byProvider,
    byProject,
    byModel,
    daily,
    balances,
    options,
    activity,
    projectFilterAttribution,
  ] = await Promise.all([
    getOverviewMetrics(),
    getSpendByProvider(filters),
    getSpendByProject(filters),
    getSpendByModel(filters),
    getDailySpend(filters),
    getLatestBalances(),
    getFilterOptions(),
    getRecentActivity(groupBy, 40, filters),
    getProjectFilterAttribution(filters),
  ]);

  const openrouterKeys = balances.filter(
    (b) => b.slug === "openrouter" && b.hasKey,
  );
  const connected = balances.filter((b) => b.hasKey);
  const openrouterBalanceSum = openrouterKeys.reduce(
    (sum, b) => sum + (b.balanceUsd ?? 0),
    0,
  );
  const openrouterHasBalance = openrouterKeys.some((b) => b.balanceUsd != null);
  const maxProvider = Math.max(...byProvider.map((r) => r.total), 0);
  const maxProject = Math.max(...byProject.map((r) => r.total), 0);
  const maxModel = Math.max(...byModel.map((r) => r.total), 0);

  const featured =
    openrouterKeys.sort(
      (a, b) =>
        (b.lastSyncAt?.getTime() ?? 0) - (a.lastSyncAt?.getTime() ?? 0),
    )[0] ?? connected[0];
  const hasManagement = connected.some((b) => b.lastSyncMeta?.isManagementKey);

  return (
    <div className="flex flex-col gap-8">
      <section className="flex items-end justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h1 className="text-3xl font-semibold tracking-tight">Overview</h1>
          <p className="text-sm text-muted-foreground">
            Aggregated view · provider sync data stays granular underneath
          </p>
        </div>
        <Badge variant="outline">Local-first</Badge>
      </section>

      <section className="grid grid-cols-2 gap-4 min-[1000px]:grid-cols-4">
        <MetricCard
          label="Month to date"
          value={formatUsd(overview.mtdSpend)}
          hint={`${overview.mtdEvents} events · all sources`}
          accent
        />
        <MetricCard
          label="7-day burn / day"
          value={formatUsdCompact(overview.burnPerDay)}
          hint="Based on trailing 7 days"
        />
        <MetricCard
          label="Projected month"
          value={formatUsd(overview.projectedMonth)}
          hint="At current pace"
        />
        <MetricCard
          label="OpenRouter balance"
          value={
            openrouterHasBalance
              ? formatUsd(openrouterBalanceSum)
              : formatUsd(null)
          }
          hint={
            openrouterHasBalance ? "Prepaid · healthy" : "not synced yet · prepaid"
          }
          accent={openrouterHasBalance}
        />
      </section>

      <section className="grid grid-cols-1 gap-6 md:grid-cols-[1.7fr_1fr]">
        <Card className="border-border p-6 shadow-xs">
          <DailyChart series={daily} title={`${period.label} spend`} />
        </Card>
        <Card className="border-border p-6 shadow-xs">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-lg font-semibold tracking-tight">Connections</h3>
            <Link
              href="/connections"
              className="text-xs font-medium text-primary hover:underline"
            >
              Manage
            </Link>
          </div>
          <div className="mt-6 flex flex-col gap-5">
            {openrouterHasBalance ? (
              <Badge
                variant="secondary"
                className="w-fit gap-1.5 font-mono text-xs"
              >
                <Wallet className="size-3.5" />
                {formatUsd(openrouterBalanceSum)} available
              </Badge>
            ) : null}
            {featured ? (
              <div className="flex items-center gap-2">
                <span className="size-2 rounded-full bg-primary" />
                <span className="text-sm font-medium">
                  {featured.displayName} connected
                </span>
                <RelativeSync
                  atIso={featured.lastSyncAt?.toISOString() ?? null}
                />
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">
                No providers connected yet.{" "}
                <Link
                  href="/connections/add"
                  className="text-primary hover:underline"
                >
                  Add provider
                </Link>
              </p>
            )}
            <p className="text-sm leading-6 text-muted-foreground">
              {hasManagement
                ? "Management key activity sync provides the detail behind these rollups."
                : "Connect a management key for per-model /activity detail behind these rollups."}
            </p>
            <Link
              href="/budgets"
              className="text-xs font-medium text-muted-foreground hover:text-primary"
            >
              Budgets & alerts →
            </Link>
          </div>
        </Card>
      </section>

      <section className="flex flex-col gap-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-col gap-1">
            <h2 className="text-xl font-semibold tracking-tight">Explore</h2>
            <p className="text-sm text-muted-foreground">
              {period.label}
              {!period.isCurrent ? " · UTC month" : null}
            </p>
          </div>
          <Suspense
            fallback={
              <p className="text-sm text-muted-foreground">Loading filters…</p>
            }
          >
            <ExploreFilters
              providers={options.providers}
              projects={options.projects}
              models={options.models}
              monthKey={period.key}
              monthLabel={period.label}
              monthIsCurrent={period.isCurrent}
              currentMonthKey={period.currentKey}
            />
          </Suspense>
        </div>
        {!period.isCurrent ? (
          <p className="text-xs text-muted-foreground">
            Past months only show spend that was synced or ingested for that
            range.
          </p>
        ) : null}
        {projectFilterAttribution ? (
          <p className="text-xs text-muted-foreground">
            Project filter ·{" "}
            {projectFilterAttribution === "ingest"
              ? "showing ingest rows (provider sync excluded for this project)"
              : "showing sync fallback (no ingest for this project yet)"}
          </p>
        ) : null}
        <div className="grid gap-6 md:grid-cols-3">
          <Card className="border-border p-5 shadow-xs">
            <h3 className="text-base font-semibold">By provider</h3>
            <div className="mt-5 flex flex-col gap-4">
              {byProvider.length === 0 ? (
                <p className="text-sm text-muted-foreground">No data</p>
              ) : (
                byProvider.map((r) => (
                  <SpendBar
                    key={r.provider}
                    label={r.provider}
                    value={r.total}
                    max={maxProvider}
                  />
                ))
              )}
            </div>
          </Card>
          <Card className="border-border p-5 shadow-xs">
            <h3 className="text-base font-semibold">By project</h3>
            <div className="mt-5 flex flex-col gap-4">
              {byProject.length === 0 ? (
                <p className="text-sm text-muted-foreground">No data</p>
              ) : (
                byProject.map((r) => (
                  <SpendBar
                    key={r.project}
                    label={r.project}
                    value={r.total}
                    max={maxProject}
                  />
                ))
              )}
            </div>
          </Card>
          <Card className="border-border p-5 shadow-xs">
            <h3 className="text-base font-semibold">By model</h3>
            <div className="mt-5 flex flex-col gap-4">
              {byModel.length === 0 ? (
                <p className="text-sm text-muted-foreground">No data</p>
              ) : (
                byModel.map((r) => (
                  <SpendBar
                    key={r.model}
                    label={r.model}
                    value={r.total}
                    max={maxModel}
                    badge="provider_sync"
                  />
                ))
              )}
            </div>
          </Card>
        </div>
      </section>

      <Suspense
        fallback={
          <p className="text-sm text-muted-foreground">Loading activity…</p>
        }
      >
        <RecentActivity rows={activity} groupBy={groupBy} />
      </Suspense>
    </div>
  );
}

function MetricCard({
  label,
  value,
  hint,
  accent,
}: {
  label: string;
  value: string;
  hint: string;
  accent?: boolean;
}) {
  return (
    <Card className="border-border p-4 shadow-xs">
      <CardContent className="flex flex-col gap-3">
        <p className="text-sm text-muted-foreground">{label}</p>
        <p
          className={`font-mono text-2xl font-semibold tabular-nums ${accent ? "text-primary" : "text-foreground"}`}
        >
          {value}
        </p>
        <p
          className={`text-xs ${accent ? "text-primary" : "text-muted-foreground"}`}
        >
          {hint}
        </p>
      </CardContent>
    </Card>
  );
}
