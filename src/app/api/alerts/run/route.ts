import { NextResponse } from "next/server";

import { runAlertChecks } from "@/lib/alerts/runner";
import { requireActiveOrgForApi } from "@/lib/auth/org";

/** POST — evaluate budgets / low balance / spikes / provider errors for the active organization. */
export async function POST(req: Request) {
  const auth = await requireActiveOrgForApi(req);
  if (!auth.ok) return auth.response;

  try {
    const summary = await runAlertChecks({
      organizationId: auth.organizationId,
    });
    return NextResponse.json(summary);
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
