import { fromAnthropicResponse } from "./anthropic";
import { fromOpenAIResponse } from "./openai";
import { fromOpenRouterResponse } from "./openrouter";
import type { CallSiteMeta, NormalizedIngest } from "./types";

export const RESPONSE_ADAPTERS = [
  "openai",
  "openrouter",
  "anthropic",
] as const;

export type ResponseAdapter = (typeof RESPONSE_ADAPTERS)[number];

/**
 * Family modality under a vendor adapter. Default `chat` preserves today's
 * token parsers. `images` / `embeddings` are reserved — use hand-built
 * `POST /api/ingest` until media parsers ship (P2).
 */
export const RESPONSE_KINDS = ["chat", "images", "embeddings"] as const;

export type ResponseKind = (typeof RESPONSE_KINDS)[number];

export const DEFAULT_RESPONSE_KIND: ResponseKind = "chat";

/**
 * Schema-on-write: map a known provider response into IngestEventInput.
 * Does not accept arbitrary webhook payloads — adapter must be explicit.
 */
export function fromProviderResponse(
  adapter: ResponseAdapter,
  res: unknown,
  meta: CallSiteMeta,
  kind: ResponseKind = DEFAULT_RESPONSE_KIND,
): NormalizedIngest {
  if (kind !== "chat") {
    throw new Error(
      `from-response kind "${kind}" is not implemented yet; POST /api/ingest with a hand-built event (unitType image|embed) until media parsers ship`,
    );
  }

  switch (adapter) {
    case "openai":
      return fromOpenAIResponse(res, meta);
    case "openrouter":
      return fromOpenRouterResponse(res, meta);
    case "anthropic":
      return fromAnthropicResponse(res, meta);
    default: {
      const _exhaustive: never = adapter;
      throw new Error(`Unknown response adapter: ${String(_exhaustive)}`);
    }
  }
}
