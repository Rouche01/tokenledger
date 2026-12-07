import { fromOpenAIResponse } from "./openai";
import type { CallSiteMeta, NormalizedIngest } from "./types";

/**
 * DeepSeek chat completions are OpenAI-compatible (usage.prompt_tokens /
 * completion_tokens + id). Reuse the OpenAI chat normalizer with provider=deepseek.
 */
export function fromDeepSeekResponse(
  res: unknown,
  meta: CallSiteMeta,
): NormalizedIngest {
  return fromOpenAIResponse(res, {
    ...meta,
    provider: meta.provider?.trim() || "deepseek",
  });
}
