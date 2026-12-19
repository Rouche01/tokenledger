"use client";

import { toPng } from "html-to-image";
import { Download, Share2, X } from "lucide-react";
import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type RefObject,
} from "react";

import { Button } from "@/components/ui/button";
import {
  displayModelName,
  formatTokenCount,
  providerLabel,
} from "@/lib/analytics/model-label";
import type { ModelVolumeRow } from "@/lib/analytics/volume";
import { cn } from "@/lib/cn";

type SnapshotRow = ModelVolumeRow & {
  displayName: string;
  providerName: string;
};

const BAR_TONES = [
  "bg-chart-1",
  "bg-chart-2",
  "bg-chart-3",
  "bg-chart-4",
  "bg-chart-5",
] as const;

function snapshotRows(rows: ModelVolumeRow[]): SnapshotRow[] {
  return [...rows]
    .map((r) => ({
      ...r,
      provider: r.provider ?? "",
      model: r.model ?? "(rollup)",
      providerName: providerLabel(r.provider ?? ""),
      displayName: displayModelName(r.provider ?? "", r.model ?? "(rollup)"),
    }))
    .sort((a, b) => {
      const aKnown = a.tokens > 0 ? 1 : 0;
      const bKnown = b.tokens > 0 ? 1 : 0;
      if (aKnown !== bKnown) return bKnown - aKnown;
      if (a.tokens !== b.tokens) return b.tokens - a.tokens;
      return (
        a.providerName.localeCompare(b.providerName) ||
        a.model.localeCompare(b.model)
      );
    });
}

function toneAt(index: number): string {
  return BAR_TONES[index % BAR_TONES.length]!;
}

function formatSharePercent(part: number, total: number): string {
  if (total <= 0) return "0.0%";
  return `${((part / total) * 100).toFixed(1)}%`;
}

function downloadDataUrl(dataUrl: string, filename: string) {
  const a = document.createElement("a");
  a.href = dataUrl;
  a.download = filename;
  a.click();
}

function rowKey(row: SnapshotRow) {
  return `${row.provider}:${row.model}`;
}

function ShareVolumeSnapshot({
  periodLabel,
  known,
  unspecified,
  exportRef,
}: {
  periodLabel: string;
  known: SnapshotRow[];
  unspecified: SnapshotRow[];
  exportRef: RefObject<HTMLDivElement | null>;
}) {
  const totalTokens = known.reduce((sum, row) => sum + row.tokens, 0);
  const leaderTokens = known[0]?.tokens ?? 0;

  return (
    <div
      ref={exportRef}
      className="w-full overflow-hidden rounded-xl border border-border bg-card text-foreground"
      style={{
        backgroundColor: "var(--card)",
        color: "var(--card-foreground)",
      }}
    >
      <div className="flex flex-col gap-3 px-4 pt-4 sm:flex-row sm:items-end sm:justify-between sm:gap-6 sm:px-6 sm:pt-6">
        <div>
          <p className="text-xs font-semibold tracking-widest text-primary">
            MODELS IN USE
          </p>
          <h3 className="mt-1 text-2xl font-semibold tracking-tight">
            {periodLabel}
          </h3>
        </div>
        <p className="max-w-xl text-sm text-muted-foreground sm:text-right">
          Relative token share · unspecified when the provider reports no token
          count
        </p>
      </div>

      <div className="flex flex-col gap-5 p-4 sm:p-6">
        {known.length > 0 ? (
          <>
            <div className="flex flex-col gap-2">
              <p className="self-end text-xs tabular-nums text-muted-foreground">
                {formatTokenCount(totalTokens)} known tokens
              </p>
              <div
                aria-label={`Share of known tokens: ${known
                  .map(
                    (row) =>
                      `${row.providerName} ${row.displayName} ${formatSharePercent(row.tokens, totalTokens)}`,
                  )
                  .join(", ")}`}
                className="flex h-4 w-full overflow-hidden rounded-md bg-muted"
              >
                {known.map((row, index) => (
                  <div
                    key={rowKey(row)}
                    aria-label={`${row.providerName} ${row.displayName} ${formatSharePercent(row.tokens, totalTokens)}`}
                    className={cn("h-full min-w-0.5", toneAt(index))}
                    style={{ flexGrow: row.tokens, flexBasis: 0 }}
                  />
                ))}
              </div>
            </div>

            <section>
              <h4 className="mb-2 text-lg font-semibold">Known-token models</h4>
              <div className="border-y border-border">
                {known.map((row, index) => {
                  const relative =
                    leaderTokens > 0 ? (row.tokens / leaderTokens) * 100 : 0;
                  return (
                    <div
                      key={rowKey(row)}
                      className="grid grid-cols-[2rem_minmax(0,1fr)] items-center gap-x-3 gap-y-2 border-b border-border py-3 last:border-b-0 sm:grid-cols-[2rem_minmax(0,1fr)_8rem_12rem] sm:gap-4"
                    >
                      <span className="font-mono text-sm text-muted-foreground">
                        {index + 1}
                      </span>
                      <div className="min-w-0">
                        <p className="text-sm">
                          <span className="text-muted-foreground">
                            {row.providerName} ·{" "}
                          </span>
                          <span className="font-semibold">{row.displayName}</span>
                        </p>
                      </div>
                      <div
                        aria-label={`Relative to ${known[0]?.displayName ?? "leader"}: ${relative.toFixed(1)}%`}
                        className="col-start-2 h-2 overflow-hidden rounded-sm bg-muted sm:col-start-auto"
                      >
                        <div
                          className={cn("h-full min-w-px", toneAt(index))}
                          style={{ width: `${Math.max(relative, 0)}%` }}
                        />
                      </div>
                      <div className="col-start-2 flex items-baseline justify-between gap-2 text-sm sm:col-start-auto">
                        <span className="font-medium tabular-nums">
                          {formatTokenCount(row.tokens)} tokens
                        </span>
                        <span className="font-semibold tabular-nums">
                          {formatSharePercent(row.tokens, totalTokens)}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          </>
        ) : (
          <p className="rounded-xl bg-muted/50 px-4 py-6 text-sm text-muted-foreground">
            No token counts reported this month.
          </p>
        )}

        {unspecified.length > 0 ? (
          <section className="rounded-lg bg-muted/50 p-3 sm:p-4">
            <h4 className="mb-3 text-sm font-medium text-muted-foreground">
              Unspecified · no token count reported
            </h4>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {unspecified.map((row) => (
                <div
                  key={rowKey(row)}
                  className="min-w-0 rounded-md bg-card p-3"
                >
                  <p className="text-sm">
                    <span className="text-muted-foreground">
                      {row.providerName} ·{" "}
                    </span>
                    <span className="font-semibold">{row.displayName}</span>
                  </p>
                  <p className="mt-2 text-xs font-medium text-primary">
                    Unspecified
                  </p>
                </div>
              ))}
            </div>
          </section>
        ) : null}
      </div>

      <footer className="border-t border-border px-4 py-3 text-xs tracking-wide text-muted-foreground sm:px-6 sm:py-4">
        Local-first · Tokenledger
      </footer>
    </div>
  );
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
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const exportRef = useRef<HTMLDivElement>(null);
  const titleId = useId();

  const ranked = useMemo(() => snapshotRows(rows), [rows]);
  const known = useMemo(
    () => ranked.filter((row) => row.tokens > 0),
    [ranked],
  );
  const unspecified = useMemo(
    () => ranked.filter((row) => row.tokens <= 0),
    [ranked],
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

  if (ranked.length === 0) return null;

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
        className="fixed inset-x-0 bottom-0 top-auto m-0 max-h-[min(92vh,56rem)] w-full max-w-none overflow-hidden rounded-t-2xl border border-border bg-card p-0 text-foreground shadow-lg open:flex open:flex-col sm:inset-auto sm:top-1/2 sm:left-1/2 sm:bottom-auto sm:max-h-[min(92vh,56rem)] sm:w-[min(64rem,calc(100vw-2rem))] sm:max-w-5xl sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-xl backdrop:bg-foreground/40"
        onClose={closeDialog}
        onClick={(e) => {
          if (e.target === dialogRef.current) closeDialog();
        }}
      >
        <div className="flex shrink-0 flex-col items-center px-4 pt-2 sm:hidden">
          <div className="h-1 w-10 rounded-full bg-muted-foreground/40" />
        </div>
        <div className="flex shrink-0 items-start justify-between gap-3 border-b border-border px-4 py-3 sm:px-6 sm:py-4">
          <div className="min-w-0">
            <h2 id={titleId} className="text-lg font-semibold tracking-tight sm:text-xl">
              Share volume
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">
              A visual snapshot of models used in {periodLabel}.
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

        <div className="min-h-0 flex-1 overflow-y-auto p-3 sm:p-5">
          <ShareVolumeSnapshot
            periodLabel={periodLabel}
            known={known}
            unspecified={unspecified}
            exportRef={exportRef}
          />
        </div>

        <div className="flex shrink-0 flex-col gap-3 border-t border-border px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-6 sm:py-4">
          <p className="text-xs text-muted-foreground">
            {error ?? "Downloads a PNG · nothing is uploaded"}
          </p>
          <div className="flex gap-2">
            <Button
              variant="secondary"
              className="h-9 flex-1 whitespace-nowrap sm:flex-none"
              onClick={closeDialog}
            >
              Close
            </Button>
            <Button
              variant="default"
              className="h-9 flex-1 gap-2 whitespace-nowrap sm:flex-none"
              disabled={busy || ranked.length === 0}
              onClick={() => void handleDownload()}
            >
              <Download className="size-4" />
              {busy ? "Exporting…" : "Download PNG"}
            </Button>
          </div>
        </div>
      </dialog>
    </>
  );
}
