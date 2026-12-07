import { NextResponse } from "next/server";

import { getLatestBalances } from "@/lib/analytics/spend";
import { requireActiveOrgForApi } from "@/lib/auth/org";

/** GET /api/meta/last-sync — latest provider sync timestamp for the Flowstep header. */
export async function GET(req: Request) {
  const auth = await requireActiveOrgForApi(req);
  if (!auth.ok) return auth.response;

  const balances = await getLatestBalances(auth.organizationId);
  const last =
    balances
      .map((b) => b.lastSyncAt)
      .filter((d): d is Date => d != null)
      .sort((a, b) => b.getTime() - a.getTime())[0] ?? null;
  return NextResponse.json({
    lastSyncAt: last ? last.toISOString() : null,
  });
}
