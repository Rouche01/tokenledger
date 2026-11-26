import type { OpenAICostsPage } from "./types";

const BASE = "https://api.openai.com/v1";

export class OpenAIApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly body?: unknown,
  ) {
    super(message);
    this.name = "OpenAIApiError";
  }
}

async function openAiGet<T>(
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
        : `OpenAI ${path} failed with ${res.status}`;
    throw new OpenAIApiError(msg, res.status, body);
  }
  return body as T;
}

/**
 * Organization daily costs. Requires an Admin API key with `api.usage.read`.
 * @see https://platform.openai.com/docs/api-reference/usage/costs
 */
export async function fetchOrganizationCosts(input: {
  apiKey: string;
  startTime: number;
  endTime?: number;
  limit?: number;
  page?: string | null;
}): Promise<OpenAICostsPage> {
  const query: Record<string, string | string[]> = {
    start_time: String(input.startTime),
    limit: String(input.limit ?? 31),
    bucket_width: "1d",
    group_by: ["line_item"],
  };
  if (input.endTime != null) query.end_time = String(input.endTime);
  if (input.page) query.page = input.page;

  return openAiGet<OpenAICostsPage>("/organization/costs", input.apiKey, query);
}

/** Paginate costs for up to ~31 daily buckets. */
export async function fetchAllOrganizationCosts(input: {
  apiKey: string;
  startTime: number;
  endTime?: number;
}): Promise<OpenAICostsPage["data"]> {
  const buckets: OpenAICostsPage["data"] = [];
  let page: string | null | undefined = undefined;
  for (let i = 0; i < 20; i += 1) {
    const res = await fetchOrganizationCosts({
      apiKey: input.apiKey,
      startTime: input.startTime,
      endTime: input.endTime,
      limit: 31,
      page,
    });
    buckets.push(...(res.data ?? []));
    if (!res.has_more || !res.next_page) break;
    page = res.next_page;
  }
  return buckets;
}
