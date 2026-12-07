import { NextResponse } from "next/server";

import { runAlertChecks } from "@/lib/alerts/runner";
import { syncAllAnthropicProviders } from "@/lib/providers/anthropic/sync";
import { syncAllFalProviders } from "@/lib/providers/fal/sync";
import { syncAllGeminiProviders } from "@/lib/providers/gemini/sync";
import { syncAllOpenAIProviders } from "@/lib/providers/openai/sync";
import { syncAllOpenRouterProviders } from "@/lib/providers/openrouter/sync";
import { syncAllDeepSeekProviders } from "@/lib/providers/deepseek/sync";
import { syncAllJinaProviders } from "@/lib/providers/jina/sync";
import { syncAllReplicateProviders } from "@/lib/providers/replicate/sync";

/**
 * POST /api/cron/sync — hit from launchd/cron every 5–15 min.
 * Optional `Authorization: Bearer $TOKENLEDGER_CRON_SECRET` when set.
 */
export async function POST(req: Request) {
  const secret = process.env.TOKENLEDGER_CRON_SECRET?.trim();
  if (secret) {
    const auth = req.headers.get("authorization") ?? "";
    if (auth !== `Bearer ${secret}`) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
  }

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

  let alerts: unknown = null;
  try {
    alerts = await runAlertChecks();
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    errors.push(`alerts: ${message}`);
    alerts = { error: message };
  }

  return NextResponse.json({
    ok: errors.length === 0,
    sync,
    alerts,
    errors,
  });
}
