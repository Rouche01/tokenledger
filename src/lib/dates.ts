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
