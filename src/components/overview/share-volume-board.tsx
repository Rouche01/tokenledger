"use client";

import { toPng } from "html-to-image";
import { Download, Share2, X } from "lucide-react";
import { useEffect, useId, useMemo, useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import type { ModelVolumeRow } from "@/lib/analytics/volume";
import { cn } from "@/lib/cn";

export const SHARE_VOLUME_CAP = 10;

type VolumeMetric = "tokens" | "requests";

type RankedRow = {
  model: string;
  value: number;
};

function rankVolumeRows(
  rows: ModelVolumeRow[],
  metric: VolumeMetric,
): RankedRow[] {
  return [...rows]
    .map((r) => ({
      model: r.model,
      value: metric === "tokens" ? r.tokens : r.requests,
    }))
    .filter((r) => r.value > 0)
    .sort((a, b) => b.value - a.value)
    .slice(0, SHARE_VOLUME_CAP);
}

function downloadDataUrl(dataUrl: string, filename: string) {
  const a = document.createElement("a");
  a.href = dataUrl;
  a.download = filename;
  a.click();
}

export function ShareVolumeBoard({
  rows,
  periodLabel,
  monthKey,
}: {
  rows: ModelVolumeRow[];
  periodLabel: string;
  /** `YYYY-MM` for download filename. */
  monthKey: string;
}) {
  const [open, setOpen] = useState(false);
  const [metric, setMetric] = useState<VolumeMetric>("tokens");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const exportRef = useRef<HTMLDivElement>(null);
  const titleId = useId();

  const ranked = useMemo(() => rankVolumeRows(rows, metric), [rows, metric]);
  const max = Math.max(...ranked.map((r) => r.value), 0);
  const hasVolume = useMemo(
    () => rows.some((r) => r.tokens > 0 || r.requests > 0),
    [rows],
  );

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open) {
      if (!dialog.open) dialog.showModal();
    } else if (dialog.open) {
      dialog.close();
    }
  }, [open]);

  function closeDialog() {
    setError(null);
    setBusy(false);
    setOpen(false);
  }

  async function handleDownload() {
    const node = exportRef.current;
    if (!node || ranked.length === 0) return;
    setBusy(true);
    setError(null);
    try {
      const dataUrl = await toPng(node, {
        pixelRatio: 2,
        cacheBust: true,
      });
      downloadDataUrl(dataUrl, `tokenledger-volume-${monthKey}.png`);
    } catch {
      setError("Could not export PNG. Try again.");
    } finally {
      setBusy(false);
    }
  }

  if (!hasVolume) return null;

  return (
    <>
      <Button
        type="button"
        variant="ghost"
        size="sm"
        className="h-8 gap-1.5 px-2 text-xs text-muted-foreground hover:text-foreground"
        onClick={() => setOpen(true)}
      >
        <Share2 className="size-3.5" />
        Share volume
      </Button>

      <dialog
        ref={dialogRef}
        aria-labelledby={titleId}
        className="fixed inset-x-0 bottom-0 top-auto m-0 max-h-[min(90vh,44rem)] w-full max-w-none overflow-hidden rounded-t-xl border border-border bg-card p-0 text-foreground shadow-lg open:flex open:flex-col sm:inset-auto sm:top-1/2 sm:left-1/2 sm:bottom-auto sm:max-h-[min(85vh,40rem)] sm:w-[min(36rem,calc(100vw-2rem))] sm:max-w-xl sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-xl backdrop:bg-foreground/40"
        onClose={closeDialog}
        onClick={(e) => {
          if (e.target === dialogRef.current) closeDialog();
        }}
      >
        <div className="share-volume-chrome flex items-start justify-between gap-3 border-b border-border px-5 py-4">
          <div className="min-w-0">
            <h2 id={titleId} className="text-lg font-semibold tracking-tight">
              Share volume board
            </h2>
            <p className="mt-1 text-xs text-muted-foreground">
              Relative ranks only · no spend or project labels
            </p>
          </div>
          <Button
            variant="ghost"
            size="sm"
            className="size-9 shrink-0 p-0"
            aria-label="Close"
            onClick={closeDialog}
          >
            <X className="size-4" />
          </Button>
        </div>

        <div className="share-volume-chrome flex flex-wrap gap-2 border-b border-border px-5 py-3">
          {(
            [
              ["tokens", "Tokens"],
              ["requests", "Requests"],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setMetric(id)}
              className={cn(
                "rounded-md px-3 py-1.5 text-xs font-medium transition-colors",
                metric === id
                  ? "bg-primary text-primary-foreground"
                  : "bg-secondary text-secondary-foreground hover:bg-accent",
              )}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-5">
          <div
            ref={exportRef}
            className="mx-auto w-full max-w-[28rem] rounded-lg border border-border bg-card p-6 text-card-foreground"
            style={{ backgroundColor: "var(--card)", color: "var(--card-foreground)" }}
          >
            <div className="flex flex-col gap-1">
              <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                Volume by model
              </p>
              <h3 className="text-xl font-semibold tracking-tight">
                {periodLabel}
              </h3>
              <p className="text-xs text-muted-foreground">
                Ranked by {metric === "tokens" ? "tokens" : "requests"} ·
                relative bars
              </p>
            </div>

            <div className="mt-6 flex flex-col gap-4">
              {ranked.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  No {metric} volume in this period
                </p>
              ) : (
                ranked.map((r, i) => {
                  const pct =
                    max > 0
                      ? Math.max(0, Math.min(100, (r.value / max) * 100))
                      : 0;
                  return (
                    <div key={r.model} className="flex flex-col gap-1.5">
                      <div className="flex items-center gap-2 text-sm">
                        <span className="w-6 shrink-0 font-mono text-xs tabular-nums text-muted-foreground">
                          {String(i + 1).padStart(2, "0")}
                        </span>
                        <span className="min-w-0 truncate font-medium">
                          {r.model}
                        </span>
                      </div>
                      <div className="ml-8 h-1.5 rounded-sm bg-muted">
                        <div
                          className="h-1.5 rounded-sm bg-primary"
                          style={{
                            width: `${pct}%`,
                            backgroundColor: "var(--primary)",
                          }}
                        />
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            <p className="mt-8 text-xs text-muted-foreground">
              Local-first · Tokenledger
            </p>
          </div>
        </div>

        <div className="share-volume-chrome flex flex-col gap-3 border-t border-border px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-xs text-muted-foreground">
            {error ?? "Downloads a PNG · nothing is uploaded"}
          </p>
          <Button
            variant="default"
            size="sm"
            className="w-full sm:w-auto"
            disabled={busy || ranked.length === 0}
            onClick={() => void handleDownload()}
          >
            <Download className="size-3.5" />
            {busy ? "Exporting…" : "Download PNG"}
          </Button>
        </div>
      </dialog>
    </>
  );
}
