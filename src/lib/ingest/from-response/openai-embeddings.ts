import {
  applyCallSite,
  asRecord,
  num,
  requireResponseObject,
  str,
} from "./shared";
import type { CallSiteMeta, NormalizedIngest } from "./types";

function countEmbeddingItems(data: unknown): number | null {
  if (!Array.isArray(data) || data.length === 0) return null;
  // One Embeddings API `data[]` entry per input. Clients may strip vectors and
  // keep `{ data: [{ index: 0 }], model, usage }` for unit count.
  return data.length;
}

/**
 * Map an OpenAI Embeddings API result → ingest.
 * Expects `{ data: [{ embedding? }], model, usage: { prompt_tokens, total_tokens } }`.
 * Uses `unitType: embed` and `units` = number of vectors; stores prompt tokens for pricing.
 */
export function fromOpenAIEmbeddingsResponse(
  res: unknown,
  meta: CallSiteMeta,
): NormalizedIngest {
  const obj = requireResponseObject(res, "fromOpenAIEmbeddingsResponse");
  const usage = asRecord(obj.usage) ?? {};

  const unitsFromData = countEmbeddingItems(obj.data);
  const inputTokens = num(
    usage.prompt_tokens,
    usage.input_tokens,
    usage.total_tokens,
    usage.promptTokens,
    usage.totalTokens,
  );
  const costUsd = num(obj.cost, usage.cost, usage.cost_usd, usage.total_cost);
  const model = str(obj.model);
  const externalId = str(obj.id);

  const hasUsageSignals = inputTokens != null || costUsd != null;

  if (unitsFromData == null && !hasUsageSignals) {
    throw new Error(
      "fromOpenAIEmbeddingsResponse: expected data[] with embeddings, or usage/cost on the response",
    );
  }

  const units = unitsFromData ?? 1;

  return applyCallSite(
    {
      provider: "openai",
      model,
      inputTokens,
      outputTokens: null,
      costUsd,
      externalId,
      unitType: "embed",
      units,
    },
    meta,
  );
}
