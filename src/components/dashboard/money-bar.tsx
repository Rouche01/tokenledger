export function MoneyBar({
  value,
  max,
  label,
}: {
  value: number;
  max: number;
  label: string;
}) {
  const pct = max > 0 ? Math.min(100, (value / max) * 100) : 0;
  return (
    <div className="grid grid-cols-[minmax(0,7rem)_1fr_auto] items-center gap-3 text-sm">
      <span className="truncate text-ink-muted" title={label}>
        {label}
      </span>
      <div className="h-2 overflow-hidden rounded-sm bg-ink/10">
        <div
          className="h-full rounded-sm bg-accent transition-[width] duration-500"
          style={{ width: `${pct}%` }}
        />
      </div>
      <span className="font-mono text-xs tabular-nums text-ink">{formatBar(value)}</span>
    </div>
  );
}

function formatBar(n: number) {
  return n.toLocaleString("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: n < 1 ? 4 : 2,
  });
}
