import { FAL_MODELS } from "@/lib/providers/fal/models";

const PROVIDER_LABELS: Record<string, string> = {
  anthropic: "Anthropic",
  openai: "OpenAI",
  openrouter: "OpenRouter",
  fal: "Fal",
  gemini: "Gemini",
  deepseek: "DeepSeek",
  replicate: "Replicate",
  jina: "Jina",
  ollama: "Ollama",
};

/** Vanity names for known Fal endpoints. Keys match billing `endpoint_id`. */
const FAL_DISPLAY_NAMES: Record<string, string> = {
  [FAL_MODELS.grounding.model]: "Florence-2 Large",
  [FAL_MODELS.segmentSam2.model]: "SAM 2",
  [FAL_MODELS.segmentSam3.model]: "SAM 3",
  [FAL_MODELS.matte.model]: "BiRefNet v2",
  [FAL_MODELS.packshot.model]: "Nano Banana Edit",
  [FAL_MODELS.tryon.model]: "FASHN Try-On v1.6",
  "fal-ai/cat-vton": "CatVTON",
};

export function providerLabel(slug: string): string {
  const key = slug.trim().toLowerCase();
  if (!key) return "unspecified";
  return PROVIDER_LABELS[key] ?? slug;
}

const TITLE_WORDS: Record<string, string> = {
  ai: "AI",
  gpt: "GPT",
  vit: "ViT",
  dino: "DINO",
  dinov3: "DINOv3",
  llm: "LLM",
  ocr: "OCR",
  sam: "SAM",
  xl: "XL",
};

function titleCaseWord(word: string): string {
  const lower = word.toLowerCase();
  if (TITLE_WORDS[lower]) return TITLE_WORDS[lower];
  if (/^v\d/i.test(word)) return `v${word.slice(1)}`;
  if (/^\d/.test(word)) return word.replace(/b$/i, "B");
  if (/^gpt/i.test(word)) {
    return word.replace(/^gpt/i, "GPT");
  }
  return word.charAt(0).toUpperCase() + word.slice(1).toLowerCase();
}

/** Fal-style vanity title: leaf id, title case, dotted versions. */
export function formatModelTitle(model: string): string {
  let value = model.trim();
  if (!value || value === "(rollup)") return "unspecified";
  value = value.replace(/:[a-f0-9]{16,}$/i, "");
  if (value.includes("/")) {
    value = value.split("/").filter(Boolean).at(-1) ?? value;
  }
  value = value.replace(/, /g, " ");
  value = value.replace(/\b20\d{2}[-_]?\d{2}[-_]?\d{2}\b/g, " ");
  value = value.replace(/\b(\d+)-(\d+)\b/g, (match, a: string, b: string) =>
    a.length === 4 ? match : `${a}.${b}`,
  );
  const words = value
    .split(/[-_\s]+/)
    .map((w) => w.trim())
    .filter(Boolean)
    .map(titleCaseWord);
  if (words[0] === "GPT" && words[1] && /^\d/.test(words[1])) {
    words.splice(0, 2, `GPT-${words[1]}`);
  }
  return words.join(" ") || "unspecified";
}

function humanizePath(model: string): string {
  const stripped = model.replace(/^fal-ai\//i, "");
  return formatModelTitle(stripped.replace(/\//g, " "));
}

/** Primary vanity name for a provider + model id. */
export function displayModelName(provider: string, model: string): string {
  const trimmed = model.trim();
  if (!trimmed || trimmed === "(rollup)") return "unspecified";

  if (provider === "fal") {
    return FAL_DISPLAY_NAMES[trimmed] ?? humanizePath(trimmed);
  }

  return formatModelTitle(trimmed);
}

/** Secondary line: canonical stored model / endpoint id. */
export function describeModel(_provider: string, model: string): string {
  const trimmed = model.trim();
  if (!trimmed || trimmed === "(rollup)") return "unspecified";
  return trimmed;
}

export function formatTokenCount(n: number): string {
  return new Intl.NumberFormat("en-US").format(n);
}
