/**
 * Fixture check for ingest cost estimates (no DB writes).
 *
 *   npx tsx cli/check-pricing.ts
 */
import { estimateCostUsd } from "../src/lib/ingest/pricing";

function approx(actual: number | null, expected: number, label: string) {
  if (actual == null) {
    console.error(`${label}: expected ~${expected}, got null`);
    process.exit(1);
  }
  if (Math.abs(actual - expected) > 1e-9) {
    console.error(`${label}: expected ~${expected}, got ${actual}`);
    process.exit(1);
  }
}

function isNull(actual: number | null, label: string) {
  if (actual != null) {
    console.error(`${label}: expected null, got ${actual}`);
    process.exit(1);
  }
}

approx(
  estimateCostUsd({
    model: "text-embedding-3-small",
    unitType: "embed",
    inputTokens: 1_000_000,
  }),
  0.02,
  "embed-3-small",
);

approx(
  estimateCostUsd({
    model: "jina-embeddings-v3",
    unitType: "embed",
    inputTokens: 1_000_000,
  }),
  0.05,
  "jina-v3",
);

isNull(
  estimateCostUsd({
    model: "text-embedding-3-small",
    unitType: "embed",
    units: 1,
  }),
  "embed-no-tokens",
);

approx(
  estimateCostUsd({
    model: "dall-e-3",
    unitType: "image",
    units: 2,
  }),
  0.08,
  "dalle-3-flat",
);

approx(
  estimateCostUsd({
    model: "gpt-image-1",
    unitType: "image",
    inputTokens: 1_000_000,
    outputTokens: 1_000_000,
  }),
  50,
  "gpt-image-1-tokens",
);

approx(
  estimateCostUsd({
    model: "gpt-4o-mini",
    unitType: "tokens",
    inputTokens: 1_000_000,
    outputTokens: 1_000_000,
  }),
  0.75,
  "chat-4o-mini",
);

isNull(
  estimateCostUsd({
    model: "fal-ai/nano-banana/edit",
    unitType: "image",
    units: 1,
  }),
  "unknown-image",
);

console.log(
  JSON.stringify(
    {
      ok: true,
      rule: "omit costUsd → estimate when known, else null (ingest stores 0)",
    },
    null,
    2,
  ),
);
