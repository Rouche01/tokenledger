import { NextResponse } from "next/server";
import { z } from "zod";

import { encryptSecret } from "@/lib/crypto";
import type { UsageTags } from "@/db/schema";

const connectBody = z.object({
  apiKey: z.string().min(10),
  displayName: z.string().optional(),
  defaultTags: z.record(z.string(), z.string()).optional(),
});

export async function handleProviderConnect(opts: {
  req: Request;
  getPrimary: () =>
    | {
        id: number;
        slug: string;
        displayName: string;
        keyLabel: string;
        defaultTagsJson: UsageTags;
        encryptedApiKey: string | null;
        lastSyncAt: Date | null;
        lastSyncError: string | null;
        lastSyncMetaJson: unknown;
      }
    | undefined;
  upsert: (input: {
    encryptedApiKey: string;
    displayName?: string;
    defaultTags?: UsageTags;
  }) => {
    id: number;
    slug: string;
    displayName: string;
    keyLabel: string;
    defaultTagsJson: UsageTags;
    encryptedApiKey: string | null;
  };
}) {
  let json: unknown;
  try {
    json = await opts.req.json();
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
    const row = opts.upsert({
      encryptedApiKey: encryptSecret(parsed.data.apiKey),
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

export function handleProviderStatus(getPrimary: () =>
  | {
      id: number;
      displayName: string;
      keyLabel: string;
      defaultTagsJson: UsageTags;
      encryptedApiKey: string | null;
      lastSyncAt: Date | null;
      lastSyncError: string | null;
      lastSyncMetaJson: unknown;
    }
  | undefined,
) {
  const row = getPrimary();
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
