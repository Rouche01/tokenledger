import { NextResponse } from "next/server";

import { syncAllAnthropicProviders } from "@/lib/providers/anthropic/sync";
import { syncAllFalProviders } from "@/lib/providers/fal/sync";
import { syncAllGeminiProviders } from "@/lib/providers/gemini/sync";
import { syncAllOpenAIProviders } from "@/lib/providers/openai/sync";
import { syncAllOpenRouterProviders } from "@/lib/providers/openrouter/sync";
import { syncAllDeepSeekProviders } from "@/lib/providers/deepseek/sync";
import { syncAllJinaProviders } from "@/lib/providers/jina/sync";
import { syncAllReplicateProviders } from "@/lib/providers/replicate/sync";

/** POST /api/sync/all — dashboard Sync button (local-first, no cron secret). */
export async function POST() {
  const errors: string[] = [];
  const sync: Record<string, unknown> = {};

  for (const [name, fn] of [
    ["openrouter", syncAllOpenRouterProviders],
    ["openai", syncAllOpenAIProviders],
    ["anthropic", syncAllAnthropicProviders],
    ["gemini", syncAllGeminiProviders],
    ["replicate", syncAllReplicateProviders],
    ["jina", syncAllJinaProviders],
    ["deepseek", syncAllDeepSeekProviders],
    ["fal", syncAllFalProviders],
  ] as const) {
    try {
      sync[name] = await fn();
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      errors.push(`${name}: ${message}`);
      sync[name] = { error: message };
    }
  }

  return NextResponse.json({
    ok: errors.length === 0,
    sync,
    errors,
  });
}
