import type {
  FalAccountBillingResponse,
  FalBillingEvent,
  FalBillingEventsResponse,
} from "./types";

const FAL_API = "https://api.fal.ai/v1";

export class FalApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = "FalApiError";
    this.status = status;
  }
}

function authHeader(apiKey: string): string {
  const key = apiKey.trim();
  return key.startsWith("Key ") ? key : `Key ${key}`;
}

async function falGet<T>(
  path: string,
  apiKey: string,
  query?: Record<string, string | undefined>,
): Promise<T> {
  const url = new URL(`${FAL_API}${path}`);
  if (query) {
    for (const [k, v] of Object.entries(query)) {
      if (v != null && v !== "") url.searchParams.set(k, v);
    }
  }
  const res = await fetch(url, {
    headers: {
      Authorization: authHeader(apiKey),
      Accept: "application/json",
    },
  });
  if (!res.ok) {
    let detail = res.statusText;
    try {
      const body = (await res.json()) as {
        error?: { message?: string; type?: string };
        detail?: string;
      };
      detail =
        body.error?.message ??
        body.detail ??
        (typeof body === "object" ? JSON.stringify(body).slice(0, 200) : detail);
    } catch {
      /* ignore */
    }
    throw new FalApiError(`Fal API ${path}: ${detail}`, res.status);
  }
  return (await res.json()) as T;
}

/** Prepaid credits remaining (expand=credits). */
export async function fetchFalCredits(apiKey: string): Promise<number | null> {
  const body = await falGet<FalAccountBillingResponse>(
    "/account/billing",
    apiKey,
    { expand: "credits" },
  );
  const bal = body.credits?.current_balance;
  return typeof bal === "number" && Number.isFinite(bal) ? bal : null;
}

/**
 * Paginate billing events for the last ~N days.
 * Needs a key with billing:usage:read (BILLING / FULL preset).
 * Fal query params are `start` / `end` (end exclusive) — not from/to.
 */
export async function fetchFalBillingEvents(opts: {
  apiKey: string;
  /** ISO date YYYY-MM-DD or full ISO8601 */
  start: string;
  /** Exclusive end (YYYY-MM-DD or ISO8601). */
  end?: string;
  limitPerPage?: number;
  maxPages?: number;
}): Promise<FalBillingEvent[]> {
  const events: FalBillingEvent[] = [];
  let cursor: string | undefined;
  const maxPages = opts.maxPages ?? 20;
  const limit = String(opts.limitPerPage ?? 500);

  for (let page = 0; page < maxPages; page++) {
    const body = await falGet<FalBillingEventsResponse>(
      "/models/billing-events",
      opts.apiKey,
      {
        start: opts.start,
        end: opts.end,
        cursor,
        limit,
      },
    );
    const batch = body.billing_events ?? [];
    events.push(...batch);
    if (!body.has_more || !body.next_cursor) break;
    cursor = body.next_cursor;
  }

  return events;
}

/** Lightweight key check — account billing endpoint. */
export async function validateFalApiKey(apiKey: string): Promise<{
  username: string | null;
  balanceUsd: number | null;
}> {
  const body = await falGet<FalAccountBillingResponse>(
    "/account/billing",
    apiKey,
    { expand: "credits" },
  );
  const bal = body.credits?.current_balance;
  return {
    username: body.username ?? null,
    balanceUsd: typeof bal === "number" && Number.isFinite(bal) ? bal : null,
  };
}
