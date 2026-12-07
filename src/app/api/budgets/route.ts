import { NextResponse } from "next/server";
import { z } from "zod";

import { BUDGET_PERIODS, BUDGET_SCOPES } from "@/db/schema";
import {
  budgetStatus,
  createBudget,
  deleteBudget,
  getBudget,
  updateBudget,
} from "@/lib/alerts/budgets";
import { requireActiveOrgForApi } from "@/lib/auth/org";

const createSchema = z.object({
  name: z.string().min(1),
  scope: z.enum(BUDGET_SCOPES).optional(),
  scopeValue: z.string().nullable().optional(),
  amountUsd: z.number().positive(),
  period: z.enum(BUDGET_PERIODS).optional(),
  thresholdsJson: z.array(z.number().positive()).optional(),
  enabled: z.boolean().optional(),
});

export async function GET(req: Request) {
  const auth = await requireActiveOrgForApi(req);
  if (!auth.ok) return auth.response;

  return NextResponse.json({ budgets: budgetStatus(auth.organizationId) });
}

export async function POST(req: Request) {
  const auth = await requireActiveOrgForApi(req);
  if (!auth.ok) return auth.response;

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
  const row = createBudget(auth.organizationId, parsed.data);
  return NextResponse.json({ budget: row }, { status: 201 });
}

const patchSchema = createSchema.partial().extend({
  id: z.number().int().positive(),
});

export async function PATCH(req: Request) {
  const auth = await requireActiveOrgForApi(req);
  if (!auth.ok) return auth.response;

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
  if (!getBudget(id, auth.organizationId)) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }
  const row = updateBudget(id, auth.organizationId, patch);
  return NextResponse.json({ budget: row });
}

export async function DELETE(req: Request) {
  const auth = await requireActiveOrgForApi(req);
  if (!auth.ok) return auth.response;

  const url = new URL(req.url);
  const id = Number(url.searchParams.get("id"));
  if (!Number.isFinite(id) || id <= 0) {
    return NextResponse.json({ error: "id required" }, { status: 400 });
  }
  if (!getBudget(id, auth.organizationId)) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }
  deleteBudget(id, auth.organizationId);
  return NextResponse.json({ ok: true });
}
