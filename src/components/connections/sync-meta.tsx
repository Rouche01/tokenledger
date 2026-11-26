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

  return (
    <p className="text-sm text-muted-foreground">
      project={project}
      {" · "}
      {balanceLabel}
      {" · Last sync "}
      {rel}
      {trailing ? ` · ${trailing}` : null}
    </p>
  );
}
