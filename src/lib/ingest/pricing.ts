import type { UnitType } from "@/db/schema";

/**
 * Rough USD fallback when ingest omits costUsd.
 * Prefer provider-reported cost whenever available.
 * Rates are approximate public list prices for personal dogfooding — not billing-grade.
 */

/** Chat / completion models: USD per 1M tokens. */
const CHAT_PER_MTOK: Record<string, { in: number; out: number }> = {
  "gpt-4o": { in: 2.5, out: 10 },
  "gpt-4o-mini": { in: 0.15, out: 0.6 },
  "gpt-4.1": { in: 2, out: 8 },
  "gpt-4.1-mini": { in: 0.4, out: 1.6 },
  "claude-sonnet-4": { in: 3, out: 15 },
  "claude-3-5-sonnet": { in: 3, out: 15 },
  "claude-haiku": { in: 0.8, out: 4 },
  "gemini-2.0-flash": { in: 0.1, out: 0.4 },
  "gemini-1.5-flash": { in: 0.075, out: 0.3 },
  "gemini-1.5-pro": { in: 1.25, out: 5 },
  "deepseek-chat": { in: 0.28, out: 0.42 },
  "deepseek-flash": { in: 0.14, out: 0.28 },
  ollama: { in: 0, out: 0 },
};

/** Embedding models: USD per 1M input tokens (output unused). */
const EMBED_PER_MTOK: Record<string, number> = {
  "text-embedding-3-small": 0.02,
  "text-embedding-3-large": 0.13,
  "text-embedding-ada-002": 0.1,
  "jina-embeddings-v3": 0.05,
  "jina-embeddings-v4": 0.05,
  "jina-clip-v2": 0.05,
};

/**
 * GPT Image family image-token rates (USD / 1M) when usage tokens are present.
 * @see OpenAI image generation pricing (gpt-image-1 ≈ $10 in / $40 out per 1M image tokens).
 */
const IMAGE_TOKEN_PER_MTOK: Record<string, { in: number; out: number }> = {
  "gpt-image-1.5": { in: 8, out: 32 },
  "gpt-image-1-mini": { in: 2.5, out: 8 },
  "gpt-image-1": { in: 10, out: 40 },
  "chatgpt-image-latest": { in: 8, out: 32 },
};

/**
 * Flat USD per image when no usage tokens (DALL·E / medium square fallback).
 * Prefer tokens for gpt-image-* when present.
 */
const IMAGE_PER_UNIT: Record<string, number> = {
  "dall-e-3": 0.04,
  "dall-e-2": 0.02,
  "gpt-image-1-mini": 0.011,
  "gpt-image-1.5": 0.034,
  "gpt-image-1": 0.042,
  "chatgpt-image-latest": 0.034,
};

function modelKey(model: string | null | undefined): string {
  return (model ?? "").toLowerCase().trim();
}

function lookupIncludes<T>(
  table: Record<string, T>,
  model: string | null | undefined,
): T | null {
  const m = modelKey(model);
  if (!m) return null;
  // Longer keys first so gpt-4o-mini wins over gpt-4o.
  const entries = Object.entries(table).sort(
    (a, b) => b[0].length - a[0].length,
  );
  for (const [key, value] of entries) {
    if (m.includes(key.toLowerCase())) return value;
  }
  return null;
}

function lookupChatRate(model: string | null | undefined): {
  in: number;
  out: number;
} {
  const m = modelKey(model);
  if (!m) return { in: 0.5, out: 1.5 };
  if (m.includes("ollama") || m.startsWith("llama") || m.includes("qwen")) {
    if (!m.includes("/")) return { in: 0, out: 0 };
  }
  return lookupIncludes(CHAT_PER_MTOK, model) ?? { in: 0.5, out: 1.5 };
}

function tokensToUsd(
  rate: { in: number; out: number },
  inputTokens: number | null | undefined,
  outputTokens: number | null | undefined,
): number {
  const inn = Number(inputTokens ?? 0);
  const out = Number(outputTokens ?? 0);
  return (inn / 1_000_000) * rate.in + (out / 1_000_000) * rate.out;
}

export type EstimateCostInput = {
  model?: string | null;
  inputTokens?: number | null;
  outputTokens?: number | null;
  unitType?: UnitType | null;
  units?: number | null;
};

/**
 * Estimate USD when costUsd is omitted.
 * Returns null when we have no usable public rate for the shape
 * (caller should persist 0 — “unknown”, not free).
 */
export function estimateCostUsd(input: EstimateCostInput): number | null {
  const unitType = input.unitType ?? "tokens";
  const hasTokens =
    (input.inputTokens != null && Number(input.inputTokens) > 0) ||
    (input.outputTokens != null && Number(input.outputTokens) > 0);
  const units =
    input.units != null && Number.isFinite(Number(input.units))
      ? Math.max(0, Number(input.units))
      : null;

  if (unitType === "embed") {
    const embedRate = lookupIncludes(EMBED_PER_MTOK, input.model);
    if (embedRate != null && hasTokens) {
      return tokensToUsd(
        { in: embedRate, out: 0 },
        input.inputTokens,
        0,
      );
    }
    // Known embed model but no token count → cannot estimate dollars.
    return null;
  }

  if (unitType === "image") {
    const imageTokenRate = lookupIncludes(IMAGE_TOKEN_PER_MTOK, input.model);
    if (imageTokenRate != null && hasTokens) {
      return tokensToUsd(imageTokenRate, input.inputTokens, input.outputTokens);
    }
    const perImage = lookupIncludes(IMAGE_PER_UNIT, input.model);
    if (perImage != null && units != null && units > 0) {
      return perImage * units;
    }
    return null;
  }

  // tokens / request / search / default — chat-style token estimate when possible
  if (hasTokens || unitType === "tokens") {
    if (!hasTokens && !modelKey(input.model)) return null;
    return tokensToUsd(
      lookupChatRate(input.model),
      input.inputTokens,
      input.outputTokens,
    );
  }

  return null;
}
