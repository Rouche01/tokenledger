import type { UsageTags } from "@/db/schema";

/** Dogfood project presets from the personal Projects inventory. */
export const PROJECT_PRESETS: Record<string, UsageTags> = {
  jobsync: { project: "jobsync" },
  stylens: { project: "stylens" },
  "relay-os": { project: "relay-os" },
  relay: { project: "relay-os" },
  voltmem: { project: "voltmem" },
};

/**
 * Suggested default project when only a provider slug is known
 * (used if the caller omits `project` and no provider connection defaults exist).
 */
export const PROVIDER_DEFAULT_PROJECT: Record<string, string> = {
  openrouter: "jobsync",
  openai: "jobsync",
  anthropic: "stylens",
  gemini: "jobsync",
  ollama: "voltmem",
  fal: "stylens",
  replicate: "stylens",
  jina: "stylens",
  deepseek: "jobsync",
  serpapi: "stylens",
};

export function resolveProjectPreset(name: string | undefined): UsageTags {
  if (!name) return {};
  return PROJECT_PRESETS[name] ?? { project: name };
}
