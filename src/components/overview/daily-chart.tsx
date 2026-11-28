"use client";

import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  XAxis,
  YAxis,
} from "recharts";

import { formatUsd } from "@/lib/money";

type Point = { day: string; total: number };

export function DailyChart({
  series,
  title = "Month spend",
}: {
  series: Point[];
  title?: string;
}) {
  const total = series.reduce((sum, p) => sum + p.total, 0);
  const data = series.map((p) => ({
    date: formatDayLabel(p.day),
    spend: Number(p.total.toFixed(4)),
  }));

  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-start justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h3 className="text-lg font-semibold tracking-tight">{title}</h3>
          <p className="text-sm text-muted-foreground">Daily provider spend</p>
        </div>
        <span className="font-mono text-sm font-medium tabular-nums text-primary">
          {formatUsd(total)} total
        </span>
      </div>
      {series.length === 0 ? (
        <p className="flex h-64 items-center justify-center text-sm text-muted-foreground">
          No spend yet
        </p>
      ) : (
        <div className="h-64 w-full pt-4">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
              <CartesianGrid
                vertical={false}
                stroke="var(--border)"
                strokeDasharray="3 3"
              />
              <XAxis
                dataKey="date"
                tickLine={false}
                axisLine={false}
                tick={{ fontSize: 11, fill: "var(--muted-foreground)" }}
                interval={4}
              />
              <YAxis
                width={36}
                tickLine={false}
                axisLine={false}
                tick={{ fontSize: 11, fill: "var(--muted-foreground)" }}
                tickFormatter={(v) => `$${v}`}
              />
              <Area
                type="monotone"
                dataKey="spend"
                name="Spend"
                stroke="var(--chart-1)"
                fill="var(--chart-1)"
                fillOpacity={0.12}
                strokeWidth={2}
                dot={false}
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      )}
    </div>
  );
}

function formatDayLabel(day: string): string {
  // day is YYYY-MM-DD
  const d = new Date(`${day}T12:00:00Z`);
  if (Number.isNaN(d.getTime())) return day;
  return d.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });
}
