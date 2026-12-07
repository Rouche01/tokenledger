import { fromAnthropicResponse } from "./anthropic";
import { fromOpenAIResponse } from "./openai";
import { fromOpenAIImagesResponse } from "./openai-images";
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
 * token parsers. `images` is implemented for OpenAI; `embeddings` still uses
 * hand-built `POST /api/ingest` until a parser ships.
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
  if (kind === "embeddings") {
    throw new Error(
      `from-response kind "embeddings" is not implemented yet; POST /api/ingest with a hand-built event (unitType embed) until embeddings parsers ship`,
    );
  }

  if (kind === "images") {
    switch (adapter) {
      case "openai":
        return fromOpenAIImagesResponse(res, meta);
      case "openrouter":
      case "anthropic":
        throw new Error(
          `from-response kind "images" is not supported for adapter "${adapter}"; use adapter "openai" or POST /api/ingest with unitType image`,
        );
      default: {
        const _exhaustive: never = adapter;
        throw new Error(`Unknown response adapter: ${String(_exhaustive)}`);
      }
    }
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
