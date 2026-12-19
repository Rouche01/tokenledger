import { NextResponse } from "next/server";
import { z } from "zod";

import { ALERT_CHANNELS, ALERT_KINDS } from "@/db/schema";
import { getAlertRule } from "@/lib/alerts/rules";
import { sendTestAlert } from "@/lib/alerts/test-delivery";
import { requireActiveOrgForApi } from "@/lib/auth/org";

const savedRuleSchema = z.object({
  ruleId: z.number().int().positive(),
});

const draftRuleSchema = z.object({
  channel: z.enum(ALERT_CHANNELS),
  target: z.string().min(1),
  botToken: z.string().min(10).optional(),
  kind: z.enum(ALERT_KINDS).optional(),
});

const bodySchema = z.union([savedRuleSchema, draftRuleSchema]);

/** POST — send a labeled test ping for a saved rule or unsaved channel draft. */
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

  try {
    if ("ruleId" in parsed.data) {
      const rule = getAlertRule(parsed.data.ruleId, auth.organizationId);
      if (!rule) {
        return NextResponse.json({ error: "Not found" }, { status: 404 });
      }
      await sendTestAlert({
        channel: rule.channel,
        target: rule.target,
        configJson: rule.configJson ?? {},
        kind: rule.kind,
      });
      return NextResponse.json({
        ok: true,
        channel: rule.channel,
        ruleId: rule.id,
      });
    }

    const configJson: Record<string, unknown> = {};
    if (parsed.data.botToken) {
      configJson.botToken = parsed.data.botToken;
    }
    await sendTestAlert({
      channel: parsed.data.channel,
      target: parsed.data.target,
      configJson,
      kind: parsed.data.kind,
    });
    return NextResponse.json({
      ok: true,
      channel: parsed.data.channel,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
