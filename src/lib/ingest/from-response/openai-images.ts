import {
  applyCallSite,
  asRecord,
  num,
  requireResponseObject,
  str,
} from "./shared";
import type { CallSiteMeta, NormalizedIngest } from "./types";

function countImageItems(data: unknown): number | null {
  if (!Array.isArray(data) || data.length === 0) return null;
  // One Images API `data[]` entry per image (url and/or b64_json). Streaming
  // clients may assemble a thin `{ data: [{}], model }` without payloads.
  return data.length;
}

/**
 * Map an OpenAI Images API result (generations / edits / variations) → ingest.
 * Expects `{ data: [{ url | b64_json }], model?, id?, usage?, cost?, created? }`.
 * Consumers should attach `model` when the vendor JSON omits it (common for DALL·E).
 */
export function fromOpenAIImagesResponse(
  res: unknown,
  meta: CallSiteMeta,
): NormalizedIngest {
  const obj = requireResponseObject(res, "fromOpenAIImagesResponse");
  const usage = asRecord(obj.usage) ?? {};

  const unitsFromData = countImageItems(obj.data);
  const inputTokens = num(
    usage.input_tokens,
    usage.prompt_tokens,
    usage.promptTokens,
  );
  const outputTokens = num(
    usage.output_tokens,
    usage.completion_tokens,
    usage.completionTokens,
  );
  const costUsd = num(obj.cost, usage.cost, usage.cost_usd, usage.total_cost);
  const model = str(obj.model);
  const externalId = str(obj.id);

  const hasUsageSignals =
    inputTokens != null || outputTokens != null || costUsd != null;

  if (unitsFromData == null && !hasUsageSignals) {
    throw new Error(
      "fromOpenAIImagesResponse: expected data[] with images, or usage/cost on the response",
    );
  }

  const units = unitsFromData ?? 1;

  const createdSec = num(obj.created);
  const occurredAt =
    createdSec != null && createdSec > 0
      ? new Date(createdSec * 1000)
      : undefined;

  return applyCallSite(
    {
      provider: "openai",
      model,
      inputTokens,
      outputTokens,
      costUsd,
      externalId,
      unitType: "image",
      units,
      occurredAt,
    },
    meta,
  );
}
