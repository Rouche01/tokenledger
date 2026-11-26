import { NextResponse } from "next/server";
import { z } from "zod";

import { UNIT_TYPES } from "@/db/schema";
import { ingestEvent, ingestEvents } from "@/lib/ingest/ingest";

const tagsSchema = z.record(z.string(), z.string()).optional();

const eventSchema = z.object({
  provider: z.string().min(1),
  model: z.string().nullable().optional(),
  costUsd: z.number().nonnegative().nullable().optional(),
  occurredAt: z.string().datetime({ offset: true }).or(z.string().min(1)).optional(),
  inputTokens: z.number().int().nonnegative().nullable().optional(),
  outputTokens: z.number().int().nonnegative().nullable().optional(),
  unitType: z.enum(UNIT_TYPES).optional(),
  units: z.number().nonnegative().nullable().optional(),
  externalId: z.string().min(1).nullable().optional(),
  keyLabel: z.string().nullable().optional(),
  tags: tagsSchema,
  project: z.string().nullable().optional(),
  source: z.string().nullable().optional(),
  agent: z.string().nullable().optional(),
  feature: z.string().nullable().optional(),
  team: z.string().nullable().optional(),
  customer: z.string().nullable().optional(),
});

const bodySchema = z.union([
  eventSchema,
  z.object({ events: z.array(eventSchema).min(1).max(500) }),
]);

function authorize(req: Request): NextResponse | null {
  const secret = process.env.TOKENLEDGER_INGEST_SECRET?.trim();
  if (!secret) return null;
  const auth = req.headers.get("authorization") ?? "";
  const header = req.headers.get("x-tokenledger-ingest-secret") ?? "";
  if (auth === `Bearer ${secret}` || header === secret) return null;
  return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
}

/** POST — ingest one or many tagged usage events. */
export async function POST(req: Request) {
  const denied = authorize(req);
  if (denied) return denied;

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

  try {
    if ("events" in parsed.data) {
      const results = ingestEvents(parsed.data.events);
      return NextResponse.json({ ok: true, count: results.length, results });
    }
    const result = ingestEvent(parsed.data);
    return NextResponse.json({ ok: true, count: 1, results: [result] });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
