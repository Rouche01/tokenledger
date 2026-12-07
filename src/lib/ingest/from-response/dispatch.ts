import { fromAnthropicResponse } from "./anthropic";
import { fromDeepSeekResponse } from "./deepseek";
import { fromOpenAIResponse } from "./openai";
import { fromOpenAIEmbeddingsResponse } from "./openai-embeddings";
import { fromOpenAIImagesResponse } from "./openai-images";
import { fromOpenRouterResponse } from "./openrouter";
import type { CallSiteMeta, NormalizedIngest } from "./types";

export const RESPONSE_ADAPTERS = [
  "openai",
  "openrouter",
  "anthropic",
  "deepseek",
] as const;

export type ResponseAdapter = (typeof RESPONSE_ADAPTERS)[number];

/**
 * Family modality under a vendor adapter. Default `chat` preserves today's
 * token parsers. `images` and `embeddings` are implemented for OpenAI;
 * Replicate/Jina embeds stay on hand-built `POST /api/ingest`.
 */
export const RESPONSE_KINDS = ["chat", "images", "embeddings"] as const;

export type ResponseKind = (typeof RESPONSE_KINDS)[number];

export const DEFAULT_RESPONSE_KIND: ResponseKind = "chat";

function rejectMediaKind(
  kind: "images" | "embeddings",
  adapter: ResponseAdapter,
): never {
  throw new Error(
    `from-response kind "${kind}" is not supported for adapter "${adapter}"; use adapter "openai" or POST /api/ingest with unitType ${kind === "images" ? "image" : "embed"}`,
  );
}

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
  if (kind === "images") {
    switch (adapter) {
      case "openai":
        return fromOpenAIImagesResponse(res, meta);
      case "openrouter":
      case "anthropic":
      case "deepseek":
        return rejectMediaKind("images", adapter);
      default: {
        const _exhaustive: never = adapter;
        throw new Error(`Unknown response adapter: ${String(_exhaustive)}`);
      }
    }
  }

  if (kind === "embeddings") {
    switch (adapter) {
      case "openai":
        return fromOpenAIEmbeddingsResponse(res, meta);
      case "openrouter":
      case "anthropic":
      case "deepseek":
        return rejectMediaKind("embeddings", adapter);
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
    case "deepseek":
      return fromDeepSeekResponse(res, meta);
    default: {
      const _exhaustive: never = adapter;
      throw new Error(`Unknown response adapter: ${String(_exhaustive)}`);
    }
  }
}
