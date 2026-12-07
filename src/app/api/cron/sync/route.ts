import { NextResponse } from "next/server";

import { runCronTick } from "@/lib/cron/tick";

/**
 * POST /api/cron/sync — hit from launchd/cron every 5–15 min.
 * Optional `Authorization: Bearer $TOKENLEDGER_CRON_SECRET` when set.
 */
export async function POST(req: Request) {
  const secret = process.env.TOKENLEDGER_CRON_SECRET?.trim();
  if (secret) {
    const auth = req.headers.get("authorization") ?? "";
    if (auth !== `Bearer ${secret}`) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
  }

  const result = await runCronTick({ alerts: true });
  return NextResponse.json(result);
}
