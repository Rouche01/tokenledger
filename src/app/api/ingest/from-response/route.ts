import { NextResponse } from "next/server";
import { z } from "zod";

import { authorizeIngest } from "@/lib/ingest/authorize";
import { RESPONSE_ADAPTERS } from "@/lib/ingest/from-response";
import { ingestFromResponse } from "@/lib/ingest/from-response/ingest";

const bodySchema = z.object({
  adapter: z.enum(RESPONSE_ADAPTERS),
  response: z.unknown(),
  project: z.string().min(1),
  keyLabel: z.string().optional(),
  agent: z.string().optional(),
  feature: z.string().optional(),
  team: z.string().optional(),
  customer: z.string().optional(),
  source: z.string().optional(),
  provider: z.string().optional(),
  occurredAt: z
    .string()
    .datetime({ offset: true })
    .or(z.string().min(1))
    .optional(),
});

/**
 * POST — normalize a known provider LLM response, then ingest.
 * Body: { adapter, response, project, keyLabel?, agent?, … }
 * Not a universal webhook: adapter must be openai | openrouter | anthropic.
 */
export async function POST(req: Request) {
  const denied = authorizeIngest(req);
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

  const {
    adapter,
    response,
    project,
    keyLabel,
    agent,
    feature,
    team,
    customer,
    source,
    provider,
    occurredAt,
  } = parsed.data;

  try {
    const result = ingestFromResponse({
      adapter,
      response,
      meta: {
        project,
        keyLabel,
        agent,
        feature,
        team,
        customer,
        source,
        provider,
        occurredAt,
      },
    });
    return NextResponse.json({ ok: true, count: 1, results: [result] });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
