import { and, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";

import { db } from "@/db";
import { providers } from "@/db/schema";
import { requireActiveOrgForApi } from "@/lib/auth/org";
import {
  getEffectiveBalance,
  recordManualBalance,
  recordManualTopUp,
} from "@/lib/balances";

const bodySchema = z.discriminatedUnion("mode", [
  z.object({
    mode: z.literal("set"),
    providerId: z.number().int().positive(),
    balanceUsd: z.number().finite().nonnegative(),
  }),
  z.object({
    mode: z.literal("topup"),
    providerId: z.number().int().positive(),
    amountUsd: z.number().finite().positive(),
  }),
]);

export async function POST(req: Request) {
  const auth = await requireActiveOrgForApi(req);
  if (!auth.ok) return auth.response;

  let json: unknown;
  try {
    json = await req.json();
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

  const provider = db
    .select()
    .from(providers)
    .where(
      and(
        eq(providers.id, parsed.data.providerId),
        eq(providers.organizationId, auth.organizationId),
      ),
    )
    .get();
  if (!provider || !provider.encryptedApiKey) {
    return NextResponse.json(
      { error: "Provider connection not found" },
      { status: 404 },
    );
  }

  try {
    if (parsed.data.mode === "set") {
      recordManualBalance(
        parsed.data.providerId,
        parsed.data.balanceUsd,
        auth.organizationId,
      );
    } else {
      recordManualTopUp(
        parsed.data.providerId,
        parsed.data.amountUsd,
        auth.organizationId,
      );
    }
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : String(err) },
      { status: 400 },
    );
  }

  const effective = getEffectiveBalance(
    parsed.data.providerId,
    auth.organizationId,
  );
  return NextResponse.json({
    providerId: parsed.data.providerId,
    ...effective,
  });
}
