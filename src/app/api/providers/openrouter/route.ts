import { NextResponse } from "next/server";
import { z } from "zod";

import { encryptSecret } from "@/lib/crypto";
import {
  getPrimaryOpenRouterProvider,
  upsertOpenRouterConnection,
} from "@/lib/providers/openrouter/sync";

const connectBody = z.object({
  apiKey: z.string().min(10),
  keyLabel: z.string().optional(),
  displayName: z.string().optional(),
  defaultTags: z
    .record(z.string(), z.string())
    .optional(),
});

/** POST — store encrypted OpenRouter API key (and optional default tags). */
export async function POST(req: Request) {
  let json: unknown;
  try {
    json = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const parsed = connectBody.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid body", details: parsed.error.flatten() },
      { status: 400 },
    );
  }

  try {
    const row = upsertOpenRouterConnection({
      encryptedApiKey: encryptSecret(parsed.data.apiKey),
      keyLabel: parsed.data.keyLabel,
      displayName: parsed.data.displayName,
      defaultTags: parsed.data.defaultTags,
    });

    return NextResponse.json({
      id: row.id,
      slug: row.slug,
      displayName: row.displayName,
      keyLabel: row.keyLabel,
      defaultTags: row.defaultTagsJson,
      hasKey: Boolean(row.encryptedApiKey),
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

/** GET — connection status without revealing the key. */
export async function GET() {
  const row = getPrimaryOpenRouterProvider();
  if (!row) {
    return NextResponse.json({ connected: false });
  }
  return NextResponse.json({
    connected: Boolean(row.encryptedApiKey),
    id: row.id,
    displayName: row.displayName,
    keyLabel: row.keyLabel,
    defaultTags: row.defaultTagsJson,
    lastSyncAt: row.lastSyncAt,
    lastSyncError: row.lastSyncError,
    lastSyncMeta: row.lastSyncMetaJson,
  });
}
