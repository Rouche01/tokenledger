import type {
  AnthropicCostBucket,
  AnthropicCostReport,
  AnthropicUsageBucket,
  AnthropicUsageReport,
} from "./types";

const BASE = "https://api.anthropic.com/v1";
const ANTHROPIC_VERSION = "2023-06-01";

export class AnthropicApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly body?: unknown,
  ) {
    super(message);
    this.name = "AnthropicApiError";
  }
}

async function anthropicGet<T>(
  path: string,
  apiKey: string,
  query?: Record<string, string | string[]>,
): Promise<T> {
  const url = new URL(`${BASE}${path}`);
  if (query) {
    for (const [k, v] of Object.entries(query)) {
      if (Array.isArray(v)) {
        for (const item of v) url.searchParams.append(k, item);
      } else {
        url.searchParams.set(k, v);
      }
    }
  }
  const res = await fetch(url, {
    headers: {
      "x-api-key": apiKey,
      "anthropic-version": ANTHROPIC_VERSION,
      Accept: "application/json",
      "User-Agent": "Tokenledger/0.1 (https://github.com/local/tokenledger)",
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
      typeof (body as { error?: { message?: string } }).error?.message === "string"
        ? (body as { error: { message: string } }).error.message
        : `Anthropic ${path} failed with ${res.status}`;
    throw new AnthropicApiError(msg, res.status, body);
  }
  return body as T;
}

/**
 * Legacy cost report (Admin API key). Amounts are decimal strings in cents.
 * @see https://docs.anthropic.com/en/api/usage-cost-api
 */
export async function fetchCostReport(input: {
  apiKey: string;
  startingAt: string;
  endingAt: string;
  page?: string | null;
}): Promise<AnthropicCostReport> {
  const query: Record<string, string | string[]> = {
    starting_at: input.startingAt,
    ending_at: input.endingAt,
    bucket_width: "1d",
    limit: "31",
    "group_by[]": ["description"],
  };
  if (input.page) query.page = input.page;
  return anthropicGet<AnthropicCostReport>(
    "/organizations/cost_report",
    input.apiKey,
    query,
  );
}

export async function fetchAllCostReport(input: {
  apiKey: string;
  startingAt: string;
  endingAt: string;
}): Promise<AnthropicCostBucket[]> {
  const buckets: AnthropicCostBucket[] = [];
  let page: string | null | undefined = undefined;
  for (let i = 0; i < 20; i += 1) {
    const res = await fetchCostReport({
      apiKey: input.apiKey,
      startingAt: input.startingAt,
      endingAt: input.endingAt,
      page,
    });
    buckets.push(...(res.data ?? []));
    if (!res.has_more || !res.next_page) break;
    page = res.next_page;
  }
  return buckets;
}

/**
 * Legacy messages usage report (Admin API key). Token quantities live here,
 * not on the cost report.
 * @see https://platform.claude.com/docs/en/api/admin-api/usage-cost/get-messages-usage-report
 */
export async function fetchUsageReport(input: {
  apiKey: string;
  startingAt: string;
  endingAt: string;
  page?: string | null;
}): Promise<AnthropicUsageReport> {
  const query: Record<string, string | string[]> = {
    starting_at: input.startingAt,
    ending_at: input.endingAt,
    bucket_width: "1d",
    limit: "31",
    "group_by[]": ["model"],
  };
  if (input.page) query.page = input.page;
  return anthropicGet<AnthropicUsageReport>(
    "/organizations/usage_report/messages",
    input.apiKey,
    query,
  );
}

function addUtcDays(d: Date, days: number): Date {
  const next = new Date(d);
  next.setUTCDate(next.getUTCDate() + days);
  return next;
}

/** Paginate usage buckets; `1d` pages max out at 31 days. */
export async function fetchAllUsageReport(input: {
  apiKey: string;
  startingAt: string;
  endingAt: string;
}): Promise<AnthropicUsageBucket[]> {
  const buckets: AnthropicUsageBucket[] = [];
  const rangeEnd = new Date(input.endingAt);
  let windowStart = new Date(input.startingAt);

  while (windowStart < rangeEnd) {
    const windowEnd = addUtcDays(windowStart, 31);
    const endingAt = (windowEnd < rangeEnd ? windowEnd : rangeEnd).toISOString();
    let page: string | null | undefined = undefined;
    for (let i = 0; i < 20; i += 1) {
      const res = await fetchUsageReport({
        apiKey: input.apiKey,
        startingAt: windowStart.toISOString(),
        endingAt,
        page,
      });
      buckets.push(...(res.data ?? []));
      if (!res.has_more || !res.next_page) break;
      page = res.next_page;
    }
    windowStart = new Date(endingAt);
  }

  return buckets;
}
