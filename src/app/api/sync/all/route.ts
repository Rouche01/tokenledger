import { NextResponse } from "next/server";

import { runCronTick } from "@/lib/cron/tick";

/** POST /api/sync/all — dashboard Sync button (local-first, no cron secret). */
export async function POST() {
  const { ok, sync, errors } = await runCronTick({ alerts: false });
  return NextResponse.json({ ok, sync, errors });
}
