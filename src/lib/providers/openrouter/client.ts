import type {
  OpenRouterActivityItem,
  OpenRouterActivityResponse,
  OpenRouterCreditsResponse,
  OpenRouterKeyData,
  OpenRouterKeyResponse,
} from "./types";

const BASE = "https://openrouter.ai/api/v1";

export class OpenRouterApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly body?: unknown,
  ) {
    super(message);
    this.name = "OpenRouterApiError";
  }
}

async function openRouterGet<T>(
  path: string,
  apiKey: string,
  query?: Record<string, string>,
): Promise<T> {
  const url = new URL(`${BASE}${path}`);
  if (query) {
    for (const [k, v] of Object.entries(query)) url.searchParams.set(k, v);
  }
  const res = await fetch(url, {
    headers: {
      Authorization: `Bearer ${apiKey}`,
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
      typeof (body as { error?: { message?: string } }).error?.message === "string"
        ? (body as { error: { message: string } }).error.message
        : `OpenRouter ${path} failed with ${res.status}`;
    throw new OpenRouterApiError(msg, res.status, body);
  }
  return body as T;
}

/** Works with a normal API key. */
export async function fetchKeyInfo(apiKey: string): Promise<OpenRouterKeyData> {
  const json = await openRouterGet<OpenRouterKeyResponse>("/key", apiKey);
  return json.data;
}

/**
 * Per-model daily activity (last ~30 UTC days). Requires a management key.
 * Returns null when the key is not allowed (403).
 */
export async function fetchActivity(
  apiKey: string,
): Promise<OpenRouterActivityItem[] | null> {
  try {
    const json = await openRouterGet<OpenRouterActivityResponse>(
      "/activity",
      apiKey,
    );
    return json.data ?? [];
  } catch (err) {
    if (err instanceof OpenRouterApiError && (err.status === 403 || err.status === 401)) {
      return null;
    }
    throw err;
  }
}

/**
 * Account credit totals. Requires a management key.
 * Returns null when unavailable.
 */
export async function fetchCredits(
  apiKey: string,
): Promise<{ totalCredits: number; totalUsage: number } | null> {
  try {
    const json = await openRouterGet<OpenRouterCreditsResponse>("/credits", apiKey);
    return {
      totalCredits: json.data.total_credits,
      totalUsage: json.data.total_usage,
    };
  } catch (err) {
    if (err instanceof OpenRouterApiError && (err.status === 403 || err.status === 401)) {
      return null;
    }
    throw err;
  }
}
