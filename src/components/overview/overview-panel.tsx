import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";

import {
  activityPageSize,
  getRecentActivity,
  type ActivityGroupBy,
} from "@/lib/analytics/activity-rollup";
import {
  DEFAULT_PROVIDER_ERROR_WINDOW_HOURS,
  listRecurringProviderErrors,
} from "@/lib/analytics/provider-errors";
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
import { getVolumeByModel } from "@/lib/analytics/volume";
import { requireActiveOrgForPage } from "@/lib/auth/org";
import { parseMonthParam } from "@/lib/dates";
import { formatUsd, formatUsdCompact } from "@/lib/money";
import { countPendingFalIngestBilling } from "@/lib/providers/fal/reconcile";

import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";

import { DailyChart } from "./daily-chart";
import { ExploreBreakdown } from "./explore-breakdown";
import { ExploreFilters } from "./explore-filters";
import { ProviderErrorStrip } from "./provider-error-strip";
import { RecentActivity } from "./recent-activity";
import { RelativeSync } from "./relative-sync";
import { ShareVolumeBoard } from "./share-volume-board";

/** Max connection rows on Overview before "+N more". */
const OVERVIEW_CONNECTIONS_CAP = 3;

function parseGroupBy(value: string | undefined): ActivityGroupBy {
  if (value === "model" || value === "raw" || value === "model-day") return value;
  return "model-day";
}

function parseActivityLimit(
  value: string | undefined,
  pageSize: number,
): number {
  const n = Number(value);
  if (!Number.isFinite(n) || n < pageSize) return pageSize;
  return Math.min(Math.floor(n), 500);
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
    activityLimit?: string;
  }>;
}) {
  const sp = await searchParams;
  await connection();
  const { organizationId } = await requireActiveOrgForPage();
  const period = parseMonthParam(sp.month);
  const filters = {
    provider: sp.provider || undefined,
    project: sp.project || undefined,
    model: sp.model || undefined,
    from: period.from,
    to: period.to,
  };
  const groupBy = parseGroupBy(sp.groupBy);
  const pageSize = activityPageSize(groupBy);
  const activityLimit = parseActivityLimit(sp.activityLimit, pageSize);

  const [
    overview,
    byProvider,
    byProject,
    byModel,
    byModelVolume,
    daily,
    balances,
    options,
    activity,
    projectFilterAttribution,
    pendingFalBilling,
    providerErrorClusters,
  ] = await Promise.all([
    getOverviewMetrics(organizationId),
    getSpendByProvider(organizationId, filters),
    getSpendByProject(organizationId, filters),
    getSpendByModel(organizationId, filters),
    getVolumeByModel(organizationId, filters),
    getDailySpend(organizationId, filters),
    getLatestBalances(organizationId),
    getFilterOptions(organizationId),
    getRecentActivity(organizationId, groupBy, activityLimit, filters),
    getProjectFilterAttribution(organizationId, filters),
    Promise.resolve(countPendingFalIngestBilling(organizationId)),
    Promise.resolve(
      listRecurringProviderErrors(organizationId, {
        windowHours: DEFAULT_PROVIDER_ERROR_WINDOW_HOURS,
      }),
    ),
  ]);

  const connected = balances
    .filter((b) => b.hasKey)
    .sort(
      (a, b) =>
        (b.lastSyncAt?.getTime() ?? 0) - (a.lastSyncAt?.getTime() ?? 0),
    );
  const prepaidWallets = connected.filter((b) => b.balanceUsd != null);
  const prepaidSum = prepaidWallets.reduce(
    (sum, b) => sum + (b.balanceUsd ?? 0),
    0,
  );
  const hasPrepaid = prepaidWallets.length > 0;
  const prepaidHint = hasPrepaid
    ? prepaidWallets.length <= 2
      ? prepaidWallets
          .map((b) => `${b.displayName} ${formatUsd(b.balanceUsd)}`)
          .join(" · ")
      : `${prepaidWallets.length} wallets`
    : "No prepaid balances synced";

  const visibleConnections = connected.slice(0, OVERVIEW_CONNECTIONS_CAP);
  const hiddenConnectionCount = Math.max(
    0,
    connected.length - OVERVIEW_CONNECTIONS_CAP,
  );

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

      <ProviderErrorStrip
        clusters={providerErrorClusters}
        windowHours={DEFAULT_PROVIDER_ERROR_WINDOW_HOURS}
      />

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
          label="Prepaid wallets"
          value={hasPrepaid ? formatUsd(prepaidSum) : formatUsd(null)}
          hint={prepaidHint}
          accent={hasPrepaid}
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
          <div className="mt-5 flex flex-col gap-4">
            {connected.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                No providers connected yet.{" "}
                <Link
                  href="/connections/add"
                  className="text-primary hover:underline"
                >
                  Add provider
                </Link>
              </p>
            ) : (
              <ul className="flex flex-col gap-3">
                {visibleConnections.map((c) => {
                  const label = c.keyLabel || c.defaultProject;
                  return (
                    <li
                      key={c.providerId}
                      className="flex items-start justify-between gap-3"
                    >
                      <div className="flex min-w-0 items-start gap-2">
                        <span className="mt-1.5 size-2 shrink-0 rounded-full bg-primary" />
                        <div className="min-w-0 flex flex-col gap-0.5">
                          <p className="truncate text-sm font-medium">
                            {c.displayName}
                            {label ? (
                              <span className="ml-1.5 font-mono text-xs font-normal text-muted-foreground">
                                {label}
                              </span>
                            ) : null}
                          </p>
                          <RelativeSync
                            atIso={c.lastSyncAt?.toISOString() ?? null}
                            compact
                          />
                        </div>
                      </div>
                      {c.balanceUsd != null ? (
                        <span className="shrink-0 font-mono text-sm tabular-nums text-muted-foreground">
                          {formatUsd(c.balanceUsd)}
                        </span>
                      ) : null}
                    </li>
                  );
                })}
              </ul>
            )}
            {hiddenConnectionCount > 0 ? (
              <Link
                href="/connections"
                className="text-xs font-medium text-primary hover:underline"
              >
                +{hiddenConnectionCount} more · Manage
              </Link>
            ) : null}
            <p className="text-xs leading-5 text-muted-foreground">
              Sync pulls usage into Tokenledger · keys stay local.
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
        {pendingFalBilling > 0 ? (
          <p className="text-xs text-muted-foreground">
            Pending billing · {pendingFalBilling} Fal ingest{" "}
            {pendingFalBilling === 1 ? "row" : "rows"} still at $0 — sync Fal
            (or run{" "}
            <span className="font-mono">npm run reconcile:fal</span>) to copy
            billed costs by request id. Month-to-date already includes sync.
          </p>
        ) : null}
        <div className="grid gap-6 md:grid-cols-3">
          <ExploreBreakdown
            title="By provider"
            periodLabel={period.label}
            entityNoun="providers"
            rows={byProvider.map((r) => ({
              key: r.provider,
              label: r.provider,
              value: r.total,
            }))}
          />
          <ExploreBreakdown
            title="By project"
            periodLabel={period.label}
            entityNoun="projects"
            rows={byProject.map((r) => ({
              key: r.project,
              label: r.project,
              value: r.total,
            }))}
          />
          <ExploreBreakdown
            title="By model"
            periodLabel={period.label}
            entityNoun="models"
            rows={byModel.map((r) => ({
              key: r.model,
              label: r.model,
              value: r.total,
            }))}
            badge="provider_sync"
            headerAction={
              <ShareVolumeBoard
                rows={byModelVolume}
                periodLabel={period.label}
                monthKey={period.key}
              />
            }
          />
        </div>
      </section>

      <Suspense
        fallback={
          <p className="text-sm text-muted-foreground">Loading activity…</p>
        }
      >
        <RecentActivity
          rows={activity.rows}
          total={activity.total}
          limit={activity.limit}
          pageSize={activity.pageSize}
          groupBy={groupBy}
        />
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
