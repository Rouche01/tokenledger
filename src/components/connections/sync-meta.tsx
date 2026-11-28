"use client";

import { useEffect, useState } from "react";

function formatRelative(atIso: string): string {
  const mins = Math.max(
    0,
    Math.round((Date.now() - new Date(atIso).getTime()) / 60_000),
  );
  if (mins < 1) return "just now";
  if (mins === 1) return "1 min ago";
  if (mins < 60) return `${mins} min ago`;
  const hours = Math.round(mins / 60);
  if (hours < 48) return `${hours}h ago`;
  return atIso.slice(0, 10);
}

/** Flowstep-style connection meta line with relative last sync. */
export function ConnectionMetaLine({
  project,
  balanceLabel,
  lastSyncAtIso,
  trailing,
}: {
  project: string;
  balanceLabel: string;
  lastSyncAtIso: string | null;
  trailing?: string | null;
}) {
  const [rel, setRel] = useState(
    lastSyncAtIso
      ? lastSyncAtIso.slice(0, 16).replace("T", " ") + "Z"
      : "not synced",
  );

  useEffect(() => {
    if (!lastSyncAtIso) {
      setRel("not synced");
      return;
    }
    const tick = () => setRel(formatRelative(lastSyncAtIso));
    tick();
    const id = window.setInterval(tick, 60_000);
    return () => window.clearInterval(id);
  }, [lastSyncAtIso]);

  const parts = [
    `project=${project}`,
    balanceLabel,
    `Last sync ${rel}`,
    trailing ?? null,
  ].filter(Boolean) as string[];

  return (
    <p className="flex flex-wrap items-baseline gap-x-1.5 gap-y-1 text-sm text-muted-foreground">
      {parts.map((part, i) => (
        <span key={`${i}-${part}`} className="inline-flex items-baseline gap-1.5">
          {i > 0 ? <span aria-hidden>·</span> : null}
          <span className="break-words">{part}</span>
        </span>
      ))}
    </p>
  );
}
