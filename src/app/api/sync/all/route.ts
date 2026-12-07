import { NextResponse } from "next/server";

import { runCronTick } from "@/lib/cron/tick";
import { SyncLockError } from "@/lib/db/sync-lock";

/** POST /api/sync/all — dashboard Sync button (local-first, no cron secret). */
export async function POST() {
  try {
    const { ok, sync, errors } = await runCronTick({ alerts: false });
    return NextResponse.json({ ok, sync, errors });
  } catch (err) {
    if (err instanceof SyncLockError) {
      return NextResponse.json({ error: err.message }, { status: 409 });
    }
    throw err;
  }
}
