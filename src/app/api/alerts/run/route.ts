import { NextResponse } from "next/server";

import { runAlertChecks } from "@/lib/alerts/runner";

/** POST — evaluate budgets / low balance / spikes and deliver via notifiers. */
export async function POST() {
  try {
    const summary = await runAlertChecks();
    return NextResponse.json(summary);
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
