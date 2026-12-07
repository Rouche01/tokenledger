import { NextResponse } from "next/server";
import { z } from "zod";

import { SyncLockError, withSyncLock } from "@/lib/db/sync-lock";

const bodySchema = z
  .object({
    providerId: z.number().int().positive().optional(),
  })
  .optional();

export async function handleProviderSync<T>(opts: {
  req: Request;
  syncOne: (providerId: number) => Promise<T>;
  syncAll: () => Promise<T[]>;
  emptyError: string;
  isApiError: (err: unknown) => err is { message: string; status: number };
}) {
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

  try {
    return await withSyncLock(async () => {
      if (parsed.data?.providerId) {
        const result = await opts.syncOne(parsed.data.providerId);
        return NextResponse.json({ results: [result] });
      }
      const results = await opts.syncAll();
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
