import {
  applyCallSite,
  asRecord,
  num,
  requireResponseObject,
  str,
} from "./shared";
import type { CallSiteMeta, NormalizedIngest } from "./types";

/**
 * Map an OpenRouter chat/completions response → ingest input.
 * OpenRouter mirrors OpenAI usage fields and often adds `usage.cost` (USD).
 */
export function fromOpenRouterResponse(
  res: unknown,
  meta: CallSiteMeta,
): NormalizedIngest {
  const obj = requireResponseObject(res, "fromOpenRouterResponse");
  const usage = asRecord(obj.usage) ?? {};

  const inputTokens = num(
    usage.prompt_tokens,
    usage.input_tokens,
    usage.native_tokens_prompt,
  );
  const outputTokens = num(
    usage.completion_tokens,
    usage.output_tokens,
    usage.native_tokens_completion,
  );
  // OpenRouter documents usage.cost as USD for the generation when present.
  const costUsd = num(
    usage.cost,
    usage.total_cost,
    obj.cost,
    asRecord(obj.usage)?.cost,
  );

  const model = str(obj.model);
  const externalId = str(obj.id, obj.generation_id);

  if (inputTokens == null && outputTokens == null && costUsd == null) {
    throw new Error(
      "fromOpenRouterResponse: no usage tokens or cost found on response",
    );
  }

  return applyCallSite(
    {
      provider: "openrouter",
      model,
      inputTokens,
      outputTokens,
      costUsd,
      externalId,
      unitType: "tokens",
    },
    meta,
  );
}
