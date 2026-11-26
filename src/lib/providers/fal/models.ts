/**
 * Canonical Fal model registry (mirrors stylens-lite-api `FAL_MODELS`).
 * Used to map billing `endpoint_id` → stylens `feature` tags.
 */
export type FalFeature =
  | "grounding"
  | "segment"
  | "matte"
  | "packshot"
  | "tryon";

export type FalModelRef = {
  model: string;
  feature: FalFeature;
};

export const FAL_MODELS = {
  grounding: {
    model: "fal-ai/florence-2-large/caption-to-phrase-grounding",
    feature: "grounding",
  },
  segmentSam2: {
    model: "fal-ai/sam2/image",
    feature: "segment",
  },
  segmentSam3: {
    model: "fal-ai/sam-3/image",
    feature: "segment",
  },
  matte: {
    model: "fal-ai/birefnet/v2",
    feature: "matte",
  },
  packshot: {
    model: "fal-ai/nano-banana/edit",
    feature: "packshot",
  },
  tryon: {
    model: "fal-ai/fashn/tryon/v1.6",
    feature: "tryon",
  },
} as const satisfies Record<string, FalModelRef>;

const FEATURE_BY_MODEL = new Map<string, FalFeature>(
  Object.values(FAL_MODELS).map((m) => [m.model, m.feature]),
);

/** Resolve stylens feature tag from a Fal endpoint/model id. */
export function featureForFalEndpoint(
  endpointId: string | null | undefined,
): FalFeature | undefined {
  if (!endpointId) return undefined;
  const exact = FEATURE_BY_MODEL.get(endpointId);
  if (exact) return exact;
  // Prefix / path variants
  for (const [model, feature] of FEATURE_BY_MODEL) {
    if (endpointId === model || endpointId.endsWith(model) || endpointId.includes(model)) {
      return feature;
    }
  }
  return undefined;
}
