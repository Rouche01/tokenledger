export function formatUsd(amount: number | null | undefined, digits = 2): string {
  if (amount == null || Number.isNaN(amount)) return "—";
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).format(amount);
}

export function formatUsdCompact(amount: number): string {
  if (Math.abs(amount) >= 100) return formatUsd(amount, 0);
  if (Math.abs(amount) >= 10) return formatUsd(amount, 2);
  return formatUsd(amount, 4);
}
