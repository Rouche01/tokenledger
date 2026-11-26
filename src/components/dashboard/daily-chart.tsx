type Point = { day: string; total: number };

export function DailyChart({ series }: { series: Point[] }) {
  const max = Math.max(...series.map((p) => p.total), 0.0001);
  return (
    <div className="flex h-36 items-end gap-1">
      {series.map((p) => {
        const h = Math.max(2, (p.total / max) * 100);
        return (
          <div
            key={p.day}
            className="group relative flex min-w-0 flex-1 flex-col justify-end"
            title={`${p.day}: $${p.total.toFixed(4)}`}
          >
            <div
              className="w-full rounded-t-sm bg-accent/80 transition-colors group-hover:bg-accent"
              style={{ height: `${h}%` }}
            />
          </div>
        );
      })}
    </div>
  );
}
