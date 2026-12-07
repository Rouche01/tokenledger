import { NextResponse } from "next/server";
import { z } from "zod";

import { requireActiveOrgForApi } from "@/lib/auth/org";
import { SyncLockError, withSyncLock } from "@/lib/db/sync-lock";
import { getProviderForOrg } from "@/lib/providers/shared";

const bodySchema = z
  .object({
    providerId: z.number().int().positive().optional(),
  })
  .optional();

export async function handleProviderSync<T>(opts: {
  req: Request;
  slug?: string;
  syncOne: (providerId: number, organizationId: string) => Promise<T>;
  syncAll: (organizationId: string) => Promise<T[]>;
  emptyError: string;
  isApiError: (err: unknown) => err is { message: string; status: number };
}) {
  const auth = await requireActiveOrgForApi(opts.req);
  if (!auth.ok) return auth.response;

  let json: unknown = undefined;
  try {
    const text = await opts.req.text();
    json = text ? JSON.parse(text) : undefined;
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const parsed = bodySchema.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid body", details: parsed.error.flatten() },
      { status: 400 },
    );
  }

  if (parsed.data?.providerId) {
    const owned = getProviderForOrg(
      parsed.data.providerId,
      auth.organizationId,
      opts.slug,
    );
    if (!owned) {
      return NextResponse.json(
        { error: "Provider connection not found" },
        { status: 404 },
      );
    }
  }

  try {
    return await withSyncLock(async () => {
      if (parsed.data?.providerId) {
        const result = await opts.syncOne(
          parsed.data.providerId,
          auth.organizationId,
        );
        return NextResponse.json({ results: [result] });
      }
      const results = await opts.syncAll(auth.organizationId);
      if (results.length === 0) {
        return NextResponse.json({ error: opts.emptyError }, { status: 404 });
      }
      return NextResponse.json({ results });
    });
  } catch (err) {
    if (err instanceof SyncLockError) {
      return NextResponse.json({ error: err.message }, { status: 409 });
    }
    if (opts.isApiError(err)) {
      return NextResponse.json(
        { error: err.message, status: err.status },
        { status: err.status === 401 || err.status === 403 ? 401 : 502 },
      );
    }
    const message = err instanceof Error ? err.message : String(err);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
