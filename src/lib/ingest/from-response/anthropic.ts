import {
  applyCallSite,
  asRecord,
  num,
  requireResponseObject,
  str,
} from "./shared";
import type { CallSiteMeta, NormalizedIngest } from "./types";

/**
 * Map an Anthropic Messages API response → ingest input.
 * Uses usage.input_tokens / output_tokens (no native USD on the message object).
 */
export function fromAnthropicResponse(
  res: unknown,
  meta: CallSiteMeta,
): NormalizedIngest {
  const obj = requireResponseObject(res, "fromAnthropicResponse");
  const usage = asRecord(obj.usage) ?? {};

  const inputTokens = num(usage.input_tokens, usage.prompt_tokens);
  const outputTokens = num(usage.output_tokens, usage.completion_tokens);
  const costUsd = num(obj.cost, usage.cost, usage.cost_usd);

  const model = str(obj.model);
  const externalId = str(obj.id);

  if (inputTokens == null && outputTokens == null && costUsd == null) {
    throw new Error(
      "fromAnthropicResponse: no usage tokens or cost found on response",
    );
  }

  return applyCallSite(
    {
      provider: "anthropic",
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
