"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

export function SyncProviderButton({
  slug,
  label,
  providerId,
  disabled,
}: {
  slug: string;
  label: string;
  /** Sync one connection; omit to sync all keys for this provider */
  providerId?: number;
  disabled?: boolean;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);
  const [hint, setHint] = useState<string | null>(null);

  async function onSync() {
    setError(null);
    setOk(null);
    setHint(null);
    try {
      const res = await fetch(`/api/sync/${slug}`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(
          providerId != null ? { providerId } : {},
        ),
      });
      const body = await res.json();
      if (!res.ok) {
        setError(body.error ?? `Sync failed (${res.status})`);
        return;
      }
      const results = (body.results ?? []) as Array<{
        keyLabel?: string;
        costRows?: number;
        daysSynced?: number;
        totalUsd?: number;
        modelCount?: number;
        mode?: string;
        note?: string;
        activityRows?: number;
        usageDaily?: number;
        balanceUsd?: number | null;
        usedKeyDailyFallback?: boolean;
        isManagementKey?: boolean;
      }>;
      const first = results[0];
      if (results.length > 1) {
        setOk(`Synced ${results.length} keys`);
        setHint(
          results
            .map((r) => r.keyLabel || "default")
            .join(", "),
        );
      } else if (first) {
        const tag = first.keyLabel ? ` (${first.keyLabel})` : "";
        if (first.mode === "key_check_only") {
          setOk(`Verified${tag} — ${first.modelCount ?? 0} models listed`);
          setHint(first.note ?? null);
        } else if (first.costRows != null) {
          setOk(
            `Synced${tag} — ${first.costRows} cost rows` +
              (first.daysSynced != null ? ` · ${first.daysSynced} days` : "") +
              (first.totalUsd != null
                ? ` · $${Number(first.totalUsd).toFixed(2)}`
                : ""),
          );
        } else if (first.usageDaily != null || first.balanceUsd != null) {
          setOk(
            `Synced${tag} — daily $${Number(first.usageDaily ?? 0).toFixed(4)}, balance ${
              first.balanceUsd == null
                ? "n/a"
                : `$${Number(first.balanceUsd).toFixed(2)}`
            }${
              first.activityRows
                ? `, ${first.activityRows} model/day rows`
                : ""
            }`,
          );
          if (first.usedKeyDailyFallback) {
            setHint(
              "Using daily rollup (no per-model breakdown). Replace with an OpenRouter management key, then sync again.",
            );
          } else if (first.isManagementKey) {
            setHint("Management key — per-model activity imported.");
          }
        } else {
          setOk(`Synced${tag}`);
        }
      } else {
        setOk("Synced");
      }
      startTransition(() => router.refresh());
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  }

  const buttonLabel =
    providerId != null
      ? pending
        ? "Syncing…"
        : "Sync"
      : pending
        ? "Syncing…"
        : `Sync ${label}`;

  return (
    <div className="flex flex-col items-start gap-2">
      <button
        type="button"
        onClick={onSync}
        disabled={disabled || pending}
        className="rounded-md bg-ink px-3 py-2 text-sm font-medium text-paper transition hover:bg-ink/90 disabled:cursor-not-allowed disabled:opacity-40"
      >
        {buttonLabel}
      </button>
      {error ? <p className="text-sm text-danger">{error}</p> : null}
      {ok ? <p className="text-sm text-accent-deep">{ok}</p> : null}
      {hint ? <p className="max-w-md text-sm text-ink-muted">{hint}</p> : null}
    </div>
  );
}
