const BASE = "https://api.replicate.com/v1";

export class ReplicateApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly body?: unknown,
  ) {
    super(message);
    this.name = "ReplicateApiError";
  }
}

export type ReplicateAccount = {
  type?: string;
  username?: string;
  name?: string;
};

/**
 * Validate a Replicate API token via GET /v1/account.
 * Tokens start with `r8_`. There is no public credit/cost endpoint for API tokens —
 * spend arrives through tagged ingest until a billing export path exists.
 */
export async function validateReplicateApiKey(apiKey: string): Promise<{
  account: ReplicateAccount;
}> {
  const res = await fetch(`${BASE}/account`, {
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
      "detail" in body &&
      typeof (body as { detail?: unknown }).detail === "string"
        ? (body as { detail: string }).detail
        : `Replicate account failed with ${res.status}`;
    throw new ReplicateApiError(msg, res.status, body);
  }
  const account =
    typeof body === "object" && body
      ? (body as ReplicateAccount)
      : ({} as ReplicateAccount);
  return { account };
}
