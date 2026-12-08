import { NextResponse } from "next/server";
import { z } from "zod";

import { UNIT_TYPES, USAGE_OUTCOMES } from "@/db/schema";
import { authorizeIngest } from "@/lib/ingest/authorize";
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
  outcome: z.enum(USAGE_OUTCOMES).optional(),
  errorCode: z.string().min(1).nullable().optional(),
  httpStatus: z.number().int().min(100).max(599).nullable().optional(),
});

const bodySchema = z.union([
  eventSchema,
  z.object({ events: z.array(eventSchema).min(1).max(500) }),
]);

/** POST — ingest one or many tagged usage events. */
export async function POST(req: Request) {
  const auth = authorizeIngest(req);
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

  try {
    if ("events" in parsed.data) {
      const results = ingestEvents(
        parsed.data.events.map((ev) => ({
          ...ev,
          organizationId: auth.organizationId,
        })),
      );
      return NextResponse.json({ ok: true, count: results.length, results });
    }
    const result = ingestEvent({
      ...parsed.data,
      organizationId: auth.organizationId,
    });
    return NextResponse.json({ ok: true, count: 1, results: [result] });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
