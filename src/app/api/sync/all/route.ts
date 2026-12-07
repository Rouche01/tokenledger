import { NextResponse } from "next/server";

import { requireActiveOrgForApi } from "@/lib/auth/org";
import { runCronTick } from "@/lib/cron/tick";
import { SyncLockError } from "@/lib/db/sync-lock";

/** POST /api/sync/all — dashboard Sync button (scoped to the active organization). */
export async function POST(req: Request) {
  const auth = await requireActiveOrgForApi(req);
  if (!auth.ok) return auth.response;

  try {
    const { ok, sync, errors } = await runCronTick({
      alerts: false,
      organizationId: auth.organizationId,
    });
    return NextResponse.json({ ok, sync, errors });
  } catch (err) {
    if (err instanceof SyncLockError) {
      return NextResponse.json({ error: err.message }, { status: 409 });
    }
    throw err;
  }
}
