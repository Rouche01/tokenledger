import { NextResponse } from "next/server";
import { z } from "zod";

import { ALERT_CHANNELS, ALERT_KINDS } from "@/db/schema";
import {
  createAlertRule,
  deleteAlertRule,
  getAlertRule,
  listAlertRulesPublic,
  updateAlertRule,
} from "@/lib/alerts/rules";

const createSchema = z.object({
  kind: z.enum(ALERT_KINDS),
  channel: z.enum(ALERT_CHANNELS).optional(),
  target: z.string().min(1),
  budgetId: z.number().int().positive().nullable().optional(),
  botToken: z.string().min(10).optional(),
  enabled: z.boolean().optional(),
  configJson: z
    .object({
      floorUsd: z.number().optional(),
      provider: z.string().optional(),
      multiplier: z.number().optional(),
      windowDays: z.number().optional(),
    })
    .optional(),
});

export async function GET() {
  return NextResponse.json({ rules: listAlertRulesPublic() });
}

export async function POST(req: Request) {
  let json: unknown;
  try {
    json = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }
  const parsed = createSchema.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid body", details: parsed.error.flatten() },
      { status: 400 },
    );
  }
  const row = createAlertRule(parsed.data);
  return NextResponse.json(
    {
      rule: {
        id: row.id,
        kind: row.kind,
        channel: row.channel,
        target: row.target,
        budgetId: row.budgetId,
        enabled: row.enabled,
      },
    },
    { status: 201 },
  );
}

const patchSchema = createSchema.partial().extend({
  id: z.number().int().positive(),
});

export async function PATCH(req: Request) {
  let json: unknown;
  try {
    json = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }
  const parsed = patchSchema.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid body", details: parsed.error.flatten() },
      { status: 400 },
    );
  }
  const { id, ...patch } = parsed.data;
  if (!getAlertRule(id)) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }
  const row = updateAlertRule(id, patch);
  return NextResponse.json({
    rule: row
      ? {
          id: row.id,
          kind: row.kind,
          channel: row.channel,
          target: row.target,
          budgetId: row.budgetId,
          enabled: row.enabled,
        }
      : null,
  });
}

export async function DELETE(req: Request) {
  const url = new URL(req.url);
  const id = Number(url.searchParams.get("id"));
  if (!Number.isFinite(id) || id <= 0) {
    return NextResponse.json({ error: "id required" }, { status: 400 });
  }
  if (!getAlertRule(id)) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }
  deleteAlertRule(id);
  return NextResponse.json({ ok: true });
}
