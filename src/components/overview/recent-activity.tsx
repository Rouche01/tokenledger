"use client";

import { ChevronDown, ChevronUp } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { useState, useTransition } from "react";

import type {
  ActivityGroupBy,
  ActivityRollupRow,
} from "@/lib/analytics/activity-rollup";
import { formatUsageDay } from "@/lib/dates";
import { formatUsdCompact } from "@/lib/money";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";

const GROUP_OPTIONS: { value: ActivityGroupBy; label: string }[] = [
  { value: "model", label: "Model" },
  { value: "model-day", label: "Model + day" },
  { value: "raw", label: "Raw (endpoint)" },
];

function formatTokens(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(0)}k`;
  return String(n);
}

export function RecentActivity({
  rows,
  groupBy,
}: {
  rows: ActivityRollupRow[];
  groupBy: ActivityGroupBy;
}) {
  const router = useRouter();
  const params = useSearchParams();
  const [pending, startTransition] = useTransition();
  const [expanded, setExpanded] = useState<string | null>(
    rows[0] && groupBy !== "raw" ? rows[0].key : null,
  );

  function setGroupBy(next: ActivityGroupBy) {
    const sp = new URLSearchParams(params.toString());
    if (next === "model-day") sp.delete("groupBy");
    else sp.set("groupBy", next);
    startTransition(() => {
      router.push(`/?${sp.toString()}`);
    });
  }

  return (
    <section className="flex flex-col gap-5">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h2 className="text-xl font-semibold tracking-tight">
            Recent activity
          </h2>
          <p className="text-sm text-muted-foreground">
            Aggregated by default · expand a row to inspect provider endpoints
          </p>
        </div>
        <div
          className={`inline-flex h-9 items-center rounded-lg bg-muted p-1 ${pending ? "opacity-60" : ""}`}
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
                onClick={() => setGroupBy(opt.value)}
                className={
                  active
                    ? "rounded-md bg-background px-3 py-1.5 text-sm font-medium text-foreground shadow-xs"
                    : "rounded-md px-3 py-1.5 text-sm text-muted-foreground hover:text-foreground"
                }
              >
                {opt.label}
              </button>
            );
          })}
        </div>
      </div>
      <p className="text-right text-xs text-muted-foreground">
        Rollups are a view layer; raw sync rows are never merged at ingest.
      </p>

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
                <CardContent className="flex flex-col gap-4">
                  <div className="flex flex-wrap items-center gap-4">
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium">
                        {row.model}
                      </p>
                      <p className="mt-1 text-xs text-muted-foreground">
                        {formatTokens(row.inputTokens + row.outputTokens)}{" "}
                        tokens
                        {row.requests > 0
                          ? ` · ${row.requests} requests`
                          : null}
                      </p>
                    </div>
                    <span className="font-mono text-sm tabular-nums">
                      {formatUsdCompact(row.costUsd)}
                    </span>
                    <Badge variant="secondary">
                      {row.endpointCount} endpoint
                      {row.endpointCount === 1 ? "" : "s"}
                    </Badge>
                    {row.day ? (
                      <span
                        className="text-sm text-muted-foreground"
                        title={`Provider usage day ${row.day} (UTC)`}
                      >
                        {formatUsageDay(row.day)}
                      </span>
                    ) : null}
                    <Button
                      variant="ghost"
                      size="sm"
                      className="h-9"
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
                  {open ? (
                    <div className="ml-4 flex flex-col gap-2 rounded-md bg-muted p-3 font-mono text-xs text-muted-foreground">
                      {row.children.map((c) => (
                        <p key={c.id}>
                          {c.model ?? "(rollup)"}
                          {c.endpoint
                            ? ` · ${c.provider} / ${c.endpoint}`
                            : ` · ${c.provider}`}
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
                      ))}
                    </div>
                  ) : null}
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
      <p className="text-xs text-muted-foreground">
        Source: management key /activity sync · dates are provider UTC usage
        days · Today/Yesterday follow your local calendar
      </p>
    </section>
  );
}

function RawTable({ rows }: { rows: ActivityRollupRow[] }) {
  return (
    <div className="overflow-x-auto rounded-lg border border-border bg-card">
      <table className="w-full min-w-[48rem] border-collapse text-left text-sm">
        <thead>
          <tr className="border-b border-border text-xs uppercase tracking-wide text-muted-foreground">
            <th className="px-4 py-2 font-medium">Date</th>
            <th className="px-4 py-2 font-medium">Model</th>
            <th className="px-4 py-2 font-medium">Endpoint</th>
            <th className="px-4 py-2 font-medium">Project</th>
            <th className="px-4 py-2 text-right font-medium">Tokens</th>
            <th className="px-4 py-2 text-right font-medium">Cost</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => {
            const c = r.children[0]!;
            return (
              <tr key={r.key} className="border-b border-border/70">
                <td
                  className="px-4 py-2 text-xs text-muted-foreground"
                  title={`Provider usage day ${c.day} (UTC)`}
                >
                  {formatUsageDay(c.day)}
                </td>
                <td className="max-w-[14rem] truncate px-4 py-2 font-mono text-xs">
                  {c.model ?? "—"}
                </td>
                <td className="px-4 py-2 text-xs text-muted-foreground">
                  {c.endpoint
                    ? `${c.provider} / ${c.endpoint}`
                    : c.provider}
                </td>
                <td className="px-4 py-2 text-muted-foreground">
                  {c.project ?? "—"}
                </td>
                <td className="px-4 py-2 text-right font-mono text-xs tabular-nums text-muted-foreground">
                  {formatTokens((c.inputTokens ?? 0) + (c.outputTokens ?? 0))}
                </td>
                <td className="px-4 py-2 text-right font-mono text-xs tabular-nums">
                  {formatUsdCompact(c.costUsd)}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
