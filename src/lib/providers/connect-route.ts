import { NextResponse } from "next/server";
import { z } from "zod";

import type { UsageTags } from "@/db/schema";
import { requireActiveOrgForApi } from "@/lib/auth/org";
import { encryptSecret } from "@/lib/crypto";

const connectBody = z.object({
  apiKey: z.string().min(10),
  keyLabel: z.string().optional(),
  displayName: z.string().optional(),
  defaultTags: z.record(z.string(), z.string()).optional(),
});

export async function handleProviderConnect(opts: {
  req: Request;
  upsert: (input: {
    organizationId: string;
    encryptedApiKey: string;
    keyLabel?: string;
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
  const auth = await requireActiveOrgForApi(opts.req);
  if (!auth.ok) return auth.response;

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
      organizationId: auth.organizationId,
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

export async function handleProviderStatus(
  listConnections: (organizationId: string) => Array<{
    id: number;
    displayName: string;
    keyLabel: string;
    defaultTagsJson: UsageTags;
    encryptedApiKey: string | null;
    lastSyncAt: Date | null;
    lastSyncError: string | null;
    lastSyncMetaJson: unknown;
  }>,
  req?: Request,
) {
  const auth = await requireActiveOrgForApi(req);
  if (!auth.ok) return auth.response;

  const rows = listConnections(auth.organizationId).filter(
    (r) => r.encryptedApiKey,
  );
  if (rows.length === 0) {
    return NextResponse.json({ connected: false, connections: [] });
  }
  return NextResponse.json({
    connected: true,
    connections: rows.map((row) => ({
      id: row.id,
      displayName: row.displayName,
      keyLabel: row.keyLabel,
      defaultTags: row.defaultTagsJson,
      lastSyncAt: row.lastSyncAt,
      lastSyncError: row.lastSyncError,
      lastSyncMeta: row.lastSyncMetaJson,
    })),
  });
}
