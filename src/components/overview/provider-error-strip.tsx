import Link from "next/link";

import type { RecurringProviderError } from "@/lib/analytics/provider-errors";
import {
  DEFAULT_PROVIDER_ERROR_WINDOW_HOURS,
  providerErrorClusterKey,
} from "@/lib/analytics/provider-errors";

function formatClusterLine(
  cluster: RecurringProviderError,
  windowHours: number,
): string {
  const model = cluster.model?.trim() || "(unknown model)";
  const errorCode = cluster.errorCode?.trim() || "error";
  return `${cluster.provider} · ${cluster.count}× ${model} · ${errorCode} in ${windowHours}h`;
}

export function ProviderErrorStrip({
  clusters,
  windowHours = DEFAULT_PROVIDER_ERROR_WINDOW_HOURS,
}: {
  clusters: RecurringProviderError[];
  windowHours?: number;
}) {
  if (clusters.length === 0) return null;

  return (
    <section
      aria-label="Provider errors"
      className="flex flex-col gap-2 border border-border border-l-2 border-l-destructive/50 bg-background px-4 py-2.5 sm:flex-row sm:items-center sm:justify-between sm:gap-6"
    >
      <div className="min-w-0 flex-1 text-sm">
        {clusters.length === 1 ? (
          <p className="break-words text-muted-foreground">
            <span className="font-medium text-foreground">Provider errors</span>
            {" — "}
            <span className="font-mono text-xs">
              {formatClusterLine(clusters[0]!, windowHours)}
            </span>
          </p>
        ) : (
          <div className="flex flex-col gap-1">
            <p className="font-medium text-foreground">Provider errors</p>
            <ul className="flex flex-col gap-0.5">
              {clusters.map((cluster) => (
                <li
                  key={providerErrorClusterKey(cluster)}
                  className="font-mono text-xs break-words text-muted-foreground"
                >
                  {formatClusterLine(cluster, windowHours)}
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
      <div className="flex shrink-0 flex-wrap items-center gap-x-4 gap-y-1 text-sm">
        <Link
          href="/?groupBy=raw#recent"
          className="font-medium text-primary hover:underline"
        >
          View in Recent (raw)
        </Link>
        <Link href="/budgets" className="text-muted-foreground hover:underline">
          Alerts
        </Link>
      </div>
    </section>
  );
}
