/**
 * Usage-day display helpers.
 *
 * Provider sync stores UTC calendar days (YYYY-MM-DD). Labels keep that UTC
 * date visible, while Today/Yesterday are judged against the viewer's local
 * calendar so "yesterday" matches how they think about the wall clock.
 */

const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;

/** Local calendar day as YYYY-MM-DD. */
export function localDayString(d = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(d);
}

/** Short month+day for a UTC usage day, e.g. "Nov 26". */
export function formatUtcDayShort(day: string): string {
  if (!DAY_RE.test(day)) return day;
  const d = new Date(`${day}T12:00:00.000Z`);
  if (Number.isNaN(d.getTime())) return day;
  return d.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });
}

/**
 * Local Today/Yesterday + short UTC date.
 * Example: "Yesterday · Nov 26 · UTC"
 */
export function formatUsageDay(day: string, now = new Date()): string {
  if (!DAY_RE.test(day)) return day;

  const today = localDayString(now);
  const y = new Date(now);
  y.setDate(y.getDate() - 1);
  const yesterday = localDayString(y);

  const short = formatUtcDayShort(day);
  if (day === today) return `Today · ${short} · UTC`;
  if (day === yesterday) return `Yesterday · ${short} · UTC`;
  return `${short} · UTC`;
}

const MONTH_RE = /^\d{4}-\d{2}$/;

export type UtcMonthPeriod = {
  /** Inclusive start of the UTC month. */
  from: Date;
  /** Exclusive start of the next UTC month. */
  to: Date;
  /** `YYYY-MM` */
  key: string;
  /** e.g. `Nov 2026` */
  label: string;
  /** True when `key` is the current UTC month. */
  isCurrent: boolean;
  /** Current UTC month key at parse time (`YYYY-MM`). */
  currentKey: string;
};

/** Current UTC month as `YYYY-MM`. */
export function utcMonthKey(d = new Date()): string {
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}

/** Shift a `YYYY-MM` key by whole months. */
export function shiftMonth(key: string, delta: number): string {
  const base = MONTH_RE.test(key) ? key : utcMonthKey();
  const [ys, ms] = base.split("-");
  const y = Number(ys);
  const m = Number(ms);
  const d = new Date(Date.UTC(y, m - 1 + delta, 1));
  return utcMonthKey(d);
}

/**
 * Parse `?month=YYYY-MM` (or default to current UTC month).
 * Range is half-open `[from, to)`.
 */
export function parseMonthParam(
  month?: string | null,
  now = new Date(),
): UtcMonthPeriod {
  const current = utcMonthKey(now);
  const key =
    month && MONTH_RE.test(month.trim()) ? month.trim() : current;
  const [ys, ms] = key.split("-");
  const y = Number(ys);
  const m = Number(ms);
  const from = new Date(Date.UTC(y, m - 1, 1));
  const to = new Date(Date.UTC(y, m, 1));
  const label = from.toLocaleDateString("en-US", {
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
  return {
    from,
    to,
    key,
    label,
    isCurrent: key === current,
    currentKey: current,
  };
}
