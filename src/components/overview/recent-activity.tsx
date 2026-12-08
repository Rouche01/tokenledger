"use client";

import { ChevronDown, ChevronUp } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  useTransition,
} from "react";

import type {
  ActivityGroupBy,
  ActivityRawRow,
  ActivityRollupRow,
} from "@/lib/analytics/activity-rollup";
import { formatUsageDay } from "@/lib/dates";
import { formatUsdCompact } from "@/lib/money";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";

const GROUP_OPTIONS: {
  value: ActivityGroupBy;
  label: string;
  shortLabel: string;
}[] = [
  { value: "model", label: "Model", shortLabel: "Model" },
  { value: "model-day", label: "Model + day", shortLabel: "Model + day" },
  { value: "raw", label: "Raw (endpoint)", shortLabel: "Raw" },
];

function formatTokens(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(0)}k`;
  return String(n);
}

type AttributionChip = { key: string; value: string };

function attributionChips(row: Pick<
  ActivityRawRow,
  "project" | "source" | "agent" | "feature"
>): AttributionChip[] {
  const chips: AttributionChip[] = [];
  if (row.project?.trim()) chips.push({ key: "project", value: row.project.trim() });
  if (row.source?.trim()) chips.push({ key: "source", value: row.source.trim() });
  if (row.agent?.trim()) chips.push({ key: "agent", value: row.agent.trim() });
  if (row.feature?.trim()) chips.push({ key: "feature", value: row.feature.trim() });
  return chips;
}

function AttributionChips({
  row,
  className,
}: {
  row: Pick<ActivityRawRow, "project" | "source" | "agent" | "feature">;
  className?: string;
}) {
  const chips = attributionChips(row);
  if (chips.length === 0) return null;
  return (
    <div className={`flex flex-wrap gap-1.5 ${className ?? ""}`}>
      {chips.map((chip) => (
        <Badge
          key={`${chip.key}:${chip.value}`}
          variant="outline"
          className="font-normal text-muted-foreground"
        >
          <span className="text-muted-foreground/80">{chip.key}</span>{" "}
          <span className="text-foreground">{chip.value}</span>
        </Badge>
      ))}
    </div>
  );
}

export function RecentActivity({
  rows,
  total,
  limit,
  pageSize,
  groupBy,
}: {
  rows: ActivityRollupRow[];
  total: number;
  limit: number;
  pageSize: number;
  groupBy: ActivityGroupBy;
}) {
  const router = useRouter();
  const params = useSearchParams();
  const [pending, startTransition] = useTransition();
  const listRef = useRef<HTMLDivElement>(null);
  const scrollTopRef = useRef(0);
  const prevRowCount = useRef(rows.length);
  const [expanded, setExpanded] = useState<string | null>(
    rows[0] && groupBy !== "raw" ? rows[0].key : null,
  );

  const shown = Math.min(rows.length, total);
  const hasMore = shown < total;

  // Keep list scroll position when Load more appends rows.
  useLayoutEffect(() => {
    const el = listRef.current;
    if (!el) return;
    if (rows.length > prevRowCount.current) {
      el.scrollTop = scrollTopRef.current;
    } else if (rows.length < prevRowCount.current) {
      el.scrollTop = 0;
    }
    prevRowCount.current = rows.length;
  }, [rows.length]);

  function pushParams(
    mutate: (sp: URLSearchParams) => void,
    opts?: { scroll?: boolean },
  ) {
    const sp = new URLSearchParams(params.toString());
    mutate(sp);
    const q = sp.toString();
    startTransition(() => {
      router.push(q ? `/?${q}` : "/", { scroll: opts?.scroll ?? true });
    });
  }

  function setGroupBy(next: ActivityGroupBy) {
    if (typeof window !== "undefined" && window.location.hash === "#recent") {
      window.history.replaceState(
        null,
        "",
        window.location.pathname + window.location.search,
      );
    }
    pushParams((sp) => {
      if (next === "model-day") sp.delete("groupBy");
      else sp.set("groupBy", next);
      // Fresh first page when switching rollup mode.
      sp.delete("activityLimit");
    });
  }

  function loadMore() {
    if (listRef.current) scrollTopRef.current = listRef.current.scrollTop;
    pushParams(
      (sp) => {
        sp.set("activityLimit", String(limit + pageSize));
      },
      { scroll: false },
    );
  }

  // Soft navigations often skip hash scroll — honor #recent from the error strip.
  useEffect(() => {
    if (typeof window === "undefined") return;
    if (window.location.hash !== "#recent") return;
    if (groupBy !== "raw") return;
    const el = document.getElementById("recent");
    if (!el) return;
    el.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [groupBy]);

  return (
    <section
      id="recent"
      className="flex scroll-mt-24 flex-col overflow-hidden rounded-xl border border-border bg-card shadow-xs"
    >
      <header className="shrink-0 flex flex-col gap-3 border-b border-border bg-card px-4 py-4 sm:px-5">
        <div className="flex flex-col gap-4 sm:flex-row sm:flex-wrap sm:items-end sm:justify-between">
          <div className="flex flex-col gap-1">
            <h2 className="text-xl font-semibold tracking-tight">
              Recent activity
            </h2>
            <p className="text-sm text-muted-foreground">
              {groupBy === "raw"
                ? "Raw rows · endpoints stay granular · failed calls show an error badge"
                : "Rollups merge across agents and features · attribution in detail · errors excluded"}
            </p>
          </div>
          <div
            className={`flex h-9 w-full items-center rounded-lg bg-muted p-1 sm:inline-flex sm:w-auto ${pending ? "opacity-60" : ""}`}
            role="tablist"
            aria-label="Group by"
          >
            {GROUP_OPTIONS.map((opt) => {
              const active = groupBy === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  title={opt.label}
                  onClick={() => setGroupBy(opt.value)}
                  className={
                    active
                      ? "min-w-0 flex-1 truncate rounded-md bg-background px-2 py-1.5 text-center text-sm font-medium text-foreground shadow-xs sm:flex-none sm:px-3"
                      : "min-w-0 flex-1 truncate rounded-md px-2 py-1.5 text-center text-sm text-muted-foreground hover:text-foreground sm:flex-none sm:px-3"
                  }
                >
                  <span className="sm:hidden">{opt.shortLabel}</span>
                  <span className="hidden sm:inline">{opt.label}</span>
                </button>
              );
            })}
          </div>
        </div>
        <p className="text-xs text-muted-foreground sm:text-right">
          Tags describe call-site attribution; rollup identity stays model
          {groupBy === "model-day" ? " + day" : ""}.
        </p>
      </header>

      <div
        ref={listRef}
        className="max-h-[min(70vh,42rem)] overflow-y-auto px-4 py-4 sm:px-5"
      >
        {rows.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            No usage yet — connect a provider and sync, or ingest tagged events.
          </p>
        ) : groupBy === "raw" ? (
          <RawTable rows={rows} />
        ) : (
          <div className="flex flex-col gap-3">
            {rows.map((row) => {
              const open = expanded === row.key;
              return (
                <Card key={row.key} className="border-border p-4 shadow-xs">
                  <CardContent className="flex flex-col gap-3">
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:gap-4">
                      <div className="min-w-0 flex-1">
                        <div className="flex items-start justify-between gap-3">
                          <p className="break-words text-sm font-medium sm:truncate">
                            {row.model}
                          </p>
                          <span className="shrink-0 font-mono text-sm tabular-nums sm:hidden">
                            {formatUsdCompact(row.costUsd)}
                          </span>
                        </div>
                        <p className="mt-1 text-xs text-muted-foreground">
                          {formatTokens(row.inputTokens + row.outputTokens)}{" "}
                          tokens
                          {row.requests > 0
                            ? ` · ${row.requests} requests`
                            : null}
                        </p>
                      </div>
                      <div className="flex flex-col gap-2 sm:shrink-0 sm:flex-row sm:items-center sm:gap-3">
                        <div className="flex flex-wrap items-center gap-2 sm:gap-3">
                          <span className="hidden font-mono text-sm tabular-nums sm:inline">
                            {formatUsdCompact(row.costUsd)}
                          </span>
                          <Badge variant="secondary">
                            {row.endpointCount} endpoint
                            {row.endpointCount === 1 ? "" : "s"}
                          </Badge>
                          {row.day ? (
                            <span
                              className="text-xs text-muted-foreground sm:text-sm"
                              title={`Provider usage day ${row.day} (UTC)`}
                            >
                              {formatUsageDay(row.day)}
                            </span>
                          ) : null}
                        </div>
                        <Button
                          variant="ghost"
                          size="sm"
                          className="h-9 w-fit -ml-2 justify-start px-2 sm:ml-0"
                          onClick={() =>
                            setExpanded((cur) =>
                              cur === row.key ? null : row.key,
                            )
                          }
                        >
                          <span>{open ? "Hide detail" : "Show detail"}</span>
                          {open ? (
                            <ChevronUp className="size-4 shrink-0" />
                          ) : (
                            <ChevronDown className="size-4 shrink-0" />
                          )}
                        </Button>
                      </div>
                    </div>
                    {open ? (
                      <div className="flex flex-col gap-3 rounded-md bg-muted p-3 sm:ml-4">
                        {row.children.map((c) => (
                          <div key={c.id} className="flex flex-col gap-1.5">
                            <p className="break-words font-mono text-xs text-muted-foreground">
                              {c.endpoint
                                ? `${c.provider} · ${c.endpoint}`
                                : c.provider}
                              {" · "}
                              {formatUsdCompact(c.costUsd)}
                              {c.inputTokens != null || c.outputTokens != null
                                ? ` · ${formatTokens((c.inputTokens ?? 0) + (c.outputTokens ?? 0))} tokens`
                                : null}
                              {" · "}
                              <span title={`Provider usage day ${c.day} (UTC)`}>
                                {formatUsageDay(c.day)}
                              </span>
                            </p>
                            <AttributionChips row={c} />
                          </div>
                        ))}
                      </div>
                    ) : null}
                  </CardContent>
                </Card>
              );
            })}
          </div>
        )}

        {total > 0 ? (
          <div className="mt-4 flex flex-col gap-3 border-t border-border pt-4 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-xs text-muted-foreground">
              Showing {shown} of {total}
            </p>
            {hasMore ? (
              <Button
                variant="outline"
                size="sm"
                className="w-full sm:w-auto"
                disabled={pending}
                onClick={loadMore}
              >
                {pending ? "Loading…" : "Load more"}
              </Button>
            ) : null}
          </div>
        ) : null}
      </div>

      <p className="border-t border-border px-4 py-3 text-xs text-muted-foreground sm:px-5">
        Dates are provider UTC usage days · Today/Yesterday follow your local
        calendar
      </p>
    </section>
  );
}

function RawTable({ rows }: { rows: ActivityRollupRow[] }) {
  return (
    <div className="overflow-x-auto rounded-lg border border-border bg-card">
      <table className="w-full min-w-[52rem] border-collapse text-left text-sm">
        <thead>
          <tr className="border-b border-border text-xs uppercase tracking-wide text-muted-foreground">
            <th className="px-4 py-2 font-medium">Date</th>
            <th className="px-4 py-2 font-medium">Model</th>
            <th className="px-4 py-2 font-medium">Endpoint</th>
            <th className="px-4 py-2 text-right font-medium">Tokens</th>
            <th className="px-4 py-2 text-right font-medium">Cost</th>
            <th className="px-4 py-2 font-medium">Tags</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => {
            const c = r.children[0]!;
            const chips = attributionChips(c);
            const isError = c.outcome === "error";
            const errorLabel =
              c.errorCode?.trim() ||
              (c.httpStatus != null ? `HTTP ${c.httpStatus}` : "error");
            return (
              <tr key={r.key} className="border-b border-border/70">
                <td
                  className="px-4 py-2 text-xs text-muted-foreground"
                  title={`Provider usage day ${c.day} (UTC)`}
                >
                  {formatUsageDay(c.day)}
                </td>
                <td className="max-w-[14rem] px-4 py-2 font-mono text-xs">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="truncate">{c.model ?? "—"}</span>
                    {isError ? (
                      <Badge
                        variant="outline"
                        className="shrink-0 border-destructive/40 font-normal text-destructive"
                        title={
                          c.httpStatus != null
                            ? `${errorLabel} · HTTP ${c.httpStatus}`
                            : errorLabel
                        }
                      >
                        {errorLabel}
                      </Badge>
                    ) : null}
                  </div>
                </td>
                <td className="px-4 py-2 text-xs text-muted-foreground">
                  {c.endpoint
                    ? `${c.provider} · ${c.endpoint}`
                    : c.provider}
                </td>
                <td className="px-4 py-2 text-right font-mono text-xs tabular-nums text-muted-foreground">
                  {isError
                    ? "—"
                    : formatTokens(
                        (c.inputTokens ?? 0) + (c.outputTokens ?? 0),
                      )}
                </td>
                <td className="px-4 py-2 text-right font-mono text-xs tabular-nums">
                  {isError ? (
                    <span className="text-muted-foreground">$0</span>
                  ) : (
                    formatUsdCompact(c.costUsd)
                  )}
                </td>
                <td className="px-4 py-2">
                  {chips.length > 0 ? (
                    <AttributionChips row={c} />
                  ) : (
                    <span className="text-xs text-muted-foreground">—</span>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
