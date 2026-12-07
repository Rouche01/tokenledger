const BASE = "https://api.jina.ai/v1";

export class JinaApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly body?: unknown,
  ) {
    super(message);
    this.name = "JinaApiError";
  }
}

/**
 * Validate a Jina API key with a tiny embeddings request.
 * `GET /v1/models` does not require a key, so it cannot verify credentials.
 * There is no public usage-history / credit-balance API for keys — spend arrives
 * via tagged ingest (`unitType: embed`) until a billing path exists.
 */
export async function validateJinaApiKey(apiKey: string): Promise<{
  model: string;
  promptTokens: number | null;
}> {
  const model = "jina-embeddings-v3";
  const res = await fetch(`${BASE}/embeddings`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey.trim()}`,
      Accept: "application/json",
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model,
      input: ["."],
    }),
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
    const detail =
      typeof body === "object" &&
      body &&
      "detail" in body &&
      typeof (body as { detail?: unknown }).detail === "string"
        ? (body as { detail: string }).detail
        : null;
    const code =
      typeof body === "object" &&
      body &&
      "code" in body &&
      typeof (body as { code?: unknown }).code === "string"
        ? (body as { code: string }).code
        : null;
    const msg =
      detail ??
      (code ? `Jina embeddings failed (${code})` : null) ??
      `Jina embeddings failed with ${res.status}`;
    throw new JinaApiError(msg, res.status, body);
  }

  const usage =
    typeof body === "object" &&
    body &&
    "usage" in body &&
    typeof (body as { usage?: unknown }).usage === "object" &&
    (body as { usage: unknown }).usage
      ? ((body as { usage: Record<string, unknown> }).usage)
      : null;
  const promptTokens =
    usage && typeof usage.prompt_tokens === "number"
      ? usage.prompt_tokens
      : usage && typeof usage.total_tokens === "number"
        ? usage.total_tokens
        : null;

  return { model, promptTokens };
}
