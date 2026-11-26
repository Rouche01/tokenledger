/**
 * Rough USD fallback when ingest sends tokens but no costUsd.
 * Prefer provider-reported cost whenever available.
 * Rates are approximate list prices for personal dogfooding — not billing-grade.
 */
const PER_MTOK: Record<string, { in: number; out: number }> = {
  // OpenAI-ish
  "gpt-4o": { in: 2.5, out: 10 },
  "gpt-4o-mini": { in: 0.15, out: 0.6 },
  "gpt-4.1": { in: 2, out: 8 },
  "gpt-4.1-mini": { in: 0.4, out: 1.6 },
  // Anthropic-ish
  "claude-sonnet-4": { in: 3, out: 15 },
  "claude-3-5-sonnet": { in: 3, out: 15 },
  "claude-haiku": { in: 0.8, out: 4 },
  // Google
  "gemini-2.0-flash": { in: 0.1, out: 0.4 },
  "gemini-1.5-flash": { in: 0.075, out: 0.3 },
  "gemini-1.5-pro": { in: 1.25, out: 5 },
  // Local / free
  ollama: { in: 0, out: 0 },
};

function lookupRate(model: string | null | undefined): { in: number; out: number } {
  if (!model) return { in: 0.5, out: 1.5 };
  const m = model.toLowerCase();
  if (m.includes("ollama") || m.startsWith("llama") || m.includes("qwen")) {
    // treat common local names as $0 unless matched above
    if (!m.includes("/")) return { in: 0, out: 0 };
  }
  for (const [key, rate] of Object.entries(PER_MTOK)) {
    if (m.includes(key.toLowerCase())) return rate;
  }
  return { in: 0.5, out: 1.5 };
}

/** Estimate USD from token counts when cost is omitted. */
export function estimateCostUsd(input: {
  model?: string | null;
  inputTokens?: number | null;
  outputTokens?: number | null;
}): number {
  const rate = lookupRate(input.model);
  const inn = Number(input.inputTokens ?? 0);
  const out = Number(input.outputTokens ?? 0);
  return (inn / 1_000_000) * rate.in + (out / 1_000_000) * rate.out;
}
