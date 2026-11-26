import { formatUsd } from "@/lib/money";

import { Badge } from "@/components/ui/badge";

export function SpendBar({
  label,
  value,
  max,
  badge,
}: {
  label: string;
  value: number;
  max: number;
  badge?: string;
}) {
  const pct = max > 0 ? Math.max(0, Math.min(100, (value / max) * 100)) : 0;
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-center justify-between gap-2 text-sm">
        <span className="truncate overflow-hidden text-ellipsis whitespace-nowrap">
          {label}
        </span>
        <span className="font-mono text-xs tabular-nums">{formatUsd(value)}</span>
      </div>
      <div className="flex items-center gap-2">
        <div className="h-1.5 flex-1 rounded-sm bg-muted">
          <div
            className="h-1.5 rounded-sm bg-primary"
            style={{ width: `${pct}%` }}
          />
        </div>
        {badge ? (
          <Badge variant="outline" className="font-mono text-[10px]">
            {badge}
          </Badge>
        ) : null}
      </div>
    </div>
  );
}
