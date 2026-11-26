import { fromAnthropicResponse } from "./anthropic";
import { fromOpenAIResponse } from "./openai";
import { fromOpenRouterResponse } from "./openrouter";
import type { CallSiteMeta, NormalizedIngest } from "./types";

export type { CallSiteMeta, NormalizedIngest } from "./types";
export { fromOpenAIResponse } from "./openai";
export { fromOpenRouterResponse } from "./openrouter";
export { fromAnthropicResponse } from "./anthropic";

export const RESPONSE_ADAPTERS = [
  "openai",
  "openrouter",
  "anthropic",
] as const;

export type ResponseAdapter = (typeof RESPONSE_ADAPTERS)[number];

/**
 * Schema-on-write: map a known provider response into IngestEventInput.
 * Does not accept arbitrary webhook payloads — adapter must be explicit.
 */
export function fromProviderResponse(
  adapter: ResponseAdapter,
  res: unknown,
  meta: CallSiteMeta,
): NormalizedIngest {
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
