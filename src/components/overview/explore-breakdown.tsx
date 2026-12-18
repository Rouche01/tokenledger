"use client";

import { X } from "lucide-react";
import {
  useEffect,
  useId,
  useRef,
  useState,
  type ReactNode,
} from "react";

import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";

import { SpendBar } from "./spend-bar";

/** Max ranked rows in each Explore column before "+N more". */
export const EXPLORE_BREAKDOWN_CAP = 5;

export type ExploreBreakdownRow = {
  key: string;
  label: string;
  value: number;
};

export function ExploreBreakdown({
  title,
  periodLabel,
  entityNoun,
  rows,
  badge,
  headerAction,
}: {
  title: string;
  /** e.g. "November 2026" — shown in the detail dialog. */
  periodLabel: string;
  /** Plural noun for footer, e.g. "models". */
  entityNoun: string;
  rows: ExploreBreakdownRow[];
  badge?: string;
  /** Optional control beside the card title (e.g. Share volume). */
  headerAction?: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const max = Math.max(...rows.map((r) => r.value), 0);
  const visible = rows.slice(0, EXPLORE_BREAKDOWN_CAP);
  const hidden = Math.max(0, rows.length - EXPLORE_BREAKDOWN_CAP);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open) {
      if (!dialog.open) dialog.showModal();
    } else if (dialog.open) {
      dialog.close();
    }
  }, [open]);

  return (
    <>
      <Card className="border-border p-5 shadow-xs">
        <div className="flex items-start justify-between gap-2">
          <h3 className="text-base font-semibold">{title}</h3>
          {headerAction}
        </div>
        <div className="mt-5 flex flex-col gap-4">
          {rows.length === 0 ? (
            <p className="text-sm text-muted-foreground">No data</p>
          ) : (
            visible.map((r) => (
              <SpendBar
                key={r.key}
                label={r.label}
                value={r.value}
                max={max}
                badge={badge}
              />
            ))
          )}
        </div>
        {hidden > 0 ? (
          <button
            type="button"
            onClick={() => setOpen(true)}
            className="mt-4 text-left text-xs font-medium text-primary hover:underline"
          >
            +{hidden} more
          </button>
        ) : null}
      </Card>

      <dialog
        ref={dialogRef}
        aria-labelledby={titleId}
        className="fixed inset-x-0 bottom-0 top-auto m-0 max-h-[min(85vh,40rem)] w-full max-w-none overflow-hidden rounded-t-xl border border-border bg-card p-0 text-foreground shadow-lg open:flex open:flex-col sm:inset-auto sm:top-1/2 sm:left-1/2 sm:bottom-auto sm:max-h-[min(80vh,36rem)] sm:w-[min(32rem,calc(100vw-2rem))] sm:max-w-lg sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-xl backdrop:bg-foreground/40"
        onClose={() => setOpen(false)}
        onClick={(e) => {
          if (e.target === dialogRef.current) setOpen(false);
        }}
      >
        <div className="flex items-start justify-between gap-3 border-b border-border px-5 py-4">
          <div className="min-w-0">
            <h2 id={titleId} className="text-lg font-semibold tracking-tight">
              {title}
            </h2>
            <p className="mt-1 text-xs text-muted-foreground">
              {periodLabel} · UTC · Explore filters apply
            </p>
          </div>
          <Button
            variant="ghost"
            size="sm"
            className="size-9 shrink-0 p-0"
            aria-label="Close"
            onClick={() => setOpen(false)}
          >
            <X className="size-4" />
          </Button>
        </div>
        <div className="flex-1 overflow-y-auto px-5 py-4">
          <div className="flex flex-col gap-4">
            {rows.map((r, i) => (
              <div key={r.key} className="flex items-start gap-3">
                <span className="w-6 shrink-0 pt-0.5 font-mono text-xs tabular-nums text-muted-foreground">
                  {String(i + 1).padStart(2, "0")}
                </span>
                <div className="min-w-0 flex-1">
                  <SpendBar
                    label={r.label}
                    value={r.value}
                    max={max}
                    badge={badge}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>
        <div className="flex flex-col gap-3 border-t border-border px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-xs text-muted-foreground">
            {rows.length} {entityNoun}
            {" · grouped view only; source rows remain granular"}
          </p>
          <Button
            variant="outline"
            size="sm"
            className="w-full sm:w-auto"
            onClick={() => setOpen(false)}
          >
            Close
          </Button>
        </div>
      </dialog>
    </>
  );
}
