const BASE = "https://generativelanguage.googleapis.com/v1beta";

export class GeminiApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly body?: unknown,
  ) {
    super(message);
    this.name = "GeminiApiError";
  }
}

/**
 * Validate a Gemini / AI Studio API key by listing models.
 * There is no public usage/cost API for a normal Gemini key —
 * Cloud Billing export is required for spend sync (later).
 */
export async function validateGeminiApiKey(apiKey: string): Promise<{
  modelCount: number;
}> {
  const url = new URL(`${BASE}/models`);
  url.searchParams.set("key", apiKey);
  url.searchParams.set("pageSize", "10");

  const res = await fetch(url, {
    headers: { Accept: "application/json" },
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
        : `Gemini models list failed with ${res.status}`;
    throw new GeminiApiError(msg, res.status, body);
  }
  const models =
    typeof body === "object" &&
    body &&
    "models" in body &&
    Array.isArray((body as { models: unknown }).models)
      ? (body as { models: unknown[] }).models
      : [];
  return { modelCount: models.length };
}
