import { NextResponse } from "next/server";
import { z } from "zod";

import { authorizeIngest } from "@/lib/ingest/authorize";
import {
  DEFAULT_RESPONSE_KIND,
  RESPONSE_ADAPTERS,
  RESPONSE_KINDS,
} from "@/lib/ingest/from-response";
import { ingestFromResponse } from "@/lib/ingest/from-response/ingest";

const bodySchema = z.object({
  adapter: z.enum(RESPONSE_ADAPTERS),
  /** Defaults to chat (token adapters). images/embeddings reserved until parsers ship. */
  kind: z.enum(RESPONSE_KINDS).optional().default(DEFAULT_RESPONSE_KIND),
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
 * Body: { adapter, response, project, kind?, keyLabel?, agent?, … }
 * Not a universal webhook: adapter must be openai | openrouter | anthropic.
 * Optional kind defaults to chat; media kinds use hand-built /api/ingest for now.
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
    kind,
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
      kind,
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
