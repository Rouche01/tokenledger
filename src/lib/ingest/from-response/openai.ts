import {
  applyCallSite,
  asRecord,
  num,
  requireResponseObject,
  str,
} from "./shared";
import type { CallSiteMeta, NormalizedIngest } from "./types";

/**
 * Map an OpenAI Chat Completions (or Responses-like) object → ingest input.
 * Reads usage.prompt_tokens / completion_tokens; cost only if the payload
 * already includes a numeric cost (rare on stock OpenAI chat).
 */
export function fromOpenAIResponse(
  res: unknown,
  meta: CallSiteMeta,
): NormalizedIngest {
  const obj = requireResponseObject(res, "fromOpenAIResponse");
  const usage = asRecord(obj.usage) ?? {};

  const inputTokens = num(
    usage.prompt_tokens,
    usage.input_tokens,
    usage.promptTokens,
  );
  const outputTokens = num(
    usage.completion_tokens,
    usage.output_tokens,
    usage.completionTokens,
  );
  const costUsd = num(obj.cost, usage.cost, usage.cost_usd, usage.total_cost);

  const model = str(obj.model);
  const externalId = str(obj.id);

  if (inputTokens == null && outputTokens == null && costUsd == null) {
    throw new Error(
      "fromOpenAIResponse: no usage tokens or cost found on response",
    );
  }

  return applyCallSite(
    {
      provider: "openai",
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
