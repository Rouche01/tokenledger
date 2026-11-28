import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { z } from "zod";

import { db } from "@/db";
import { providers } from "@/db/schema";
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
    .where(eq(providers.id, parsed.data.providerId))
    .get();
  if (!provider || !provider.encryptedApiKey) {
    return NextResponse.json(
      { error: "Provider connection not found" },
      { status: 404 },
    );
  }

  try {
    if (parsed.data.mode === "set") {
      recordManualBalance(parsed.data.providerId, parsed.data.balanceUsd);
    } else {
      recordManualTopUp(parsed.data.providerId, parsed.data.amountUsd);
    }
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : String(err) },
      { status: 400 },
    );
  }

  const effective = getEffectiveBalance(parsed.data.providerId);
  return NextResponse.json({
    providerId: parsed.data.providerId,
    ...effective,
  });
}
