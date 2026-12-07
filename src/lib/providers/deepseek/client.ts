const BASE = "https://api.deepseek.com";

export class DeepSeekApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly body?: unknown,
  ) {
    super(message);
    this.name = "DeepSeekApiError";
  }
}

export type DeepSeekBalanceInfo = {
  currency?: string;
  total_balance?: string;
  granted_balance?: string;
  topped_up_balance?: string;
};

export type DeepSeekBalanceResponse = {
  is_available?: boolean;
  balance_infos?: DeepSeekBalanceInfo[];
};

function parseBalanceAmount(raw: string | undefined): number | null {
  if (raw == null || raw.trim() === "") return null;
  const n = Number(raw);
  return Number.isFinite(n) ? n : null;
}

/**
 * Prefer USD wallet for Tokenledger balances; ignore other currencies rather than
 * mislabeling CNY as USD.
 */
export function pickUsdBalanceUsd(
  body: DeepSeekBalanceResponse,
): number | null {
  const infos = Array.isArray(body.balance_infos) ? body.balance_infos : [];
  const usd = infos.find(
    (row) => (row.currency ?? "").toUpperCase() === "USD",
  );
  if (!usd) return null;
  return parseBalanceAmount(usd.total_balance);
}

/**
 * Validate a DeepSeek API key and read prepaid balance via GET /user/balance.
 * There is no public usage-history endpoint — spend arrives via tagged ingest /
 * from-response (OpenAI-compatible chat shapes).
 */
export async function fetchDeepSeekBalance(apiKey: string): Promise<{
  balanceUsd: number | null;
  isAvailable: boolean | null;
  currencies: string[];
}> {
  const res = await fetch(`${BASE}/user/balance`, {
    headers: {
      Authorization: `Bearer ${apiKey.trim()}`,
      Accept: "application/json",
    },
    cache: "no-store",
  });
  const text = await res.text();
  let body: unknown = undefined;
  try {
    body = text ? JSON.parse(text) : undefined;
  } catch {
    body = text;
  }
  if (!res.ok) {
    const msg =
      typeof body === "object" &&
      body &&
      "error" in body &&
      typeof (body as { error?: { message?: string } }).error?.message ===
        "string"
        ? (body as { error: { message: string } }).error.message
        : `DeepSeek balance failed with ${res.status}`;
    throw new DeepSeekApiError(msg, res.status, body);
  }

  const parsed =
    typeof body === "object" && body
      ? (body as DeepSeekBalanceResponse)
      : ({} as DeepSeekBalanceResponse);
  const infos = Array.isArray(parsed.balance_infos) ? parsed.balance_infos : [];
  const currencies = infos
    .map((row) => (row.currency ?? "").toUpperCase())
    .filter(Boolean);

  return {
    balanceUsd: pickUsdBalanceUsd(parsed),
    isAvailable:
      typeof parsed.is_available === "boolean" ? parsed.is_available : null,
    currencies,
  };
}
