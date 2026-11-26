"use client";

import { useEffect, useState } from "react";

export function RelativeSync({ atIso }: { atIso: string | null }) {
  const [label, setLabel] = useState(
    atIso ? `Last sync ${atIso.slice(0, 16).replace("T", " ")}Z` : "not synced",
  );

  useEffect(() => {
    if (!atIso) {
      setLabel("not synced");
      return;
    }
    function tick() {
      const mins = Math.max(
        0,
        Math.round((Date.now() - new Date(atIso!).getTime()) / 60_000),
      );
      if (mins < 1) setLabel("Last sync just now");
      else if (mins === 1) setLabel("Last sync 1 min ago");
      else if (mins < 60) setLabel(`Last sync ${mins} min ago`);
      else {
        const hours = Math.round(mins / 60);
        if (hours < 48) setLabel(`Last sync ${hours}h ago`);
        else setLabel(`Last sync ${atIso!.slice(0, 10)}`);
      }
    }
    tick();
    const id = window.setInterval(tick, 60_000);
    return () => window.clearInterval(id);
  }, [atIso]);

  return <span className="ml-auto text-xs text-muted-foreground">{label}</span>;
}
