import { NextResponse } from "next/server";
import { z } from "zod";

import {
  syncAllOpenRouterProviders,
  syncOpenRouterProvider,
} from "@/lib/providers/openrouter/sync";
import { OpenRouterApiError } from "@/lib/providers/openrouter/client";

const bodySchema = z
  .object({
    providerId: z.number().int().positive().optional(),
  })
  .optional();

/** POST — pull OpenRouter key usage / activity / balance into SQLite. */
export async function POST(req: Request) {
  let json: unknown = undefined;
  try {
    const text = await req.text();
    json = text ? JSON.parse(text) : undefined;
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
    if (parsed.data?.providerId) {
      const result = await syncOpenRouterProvider(parsed.data.providerId);
      return NextResponse.json({ results: [result] });
    }
    const results = await syncAllOpenRouterProviders();
    if (results.length === 0) {
      return NextResponse.json(
        {
          error:
            "No OpenRouter connection found. POST /api/providers/openrouter first.",
        },
        { status: 404 },
      );
    }
    return NextResponse.json({ results });
  } catch (err) {
    if (err instanceof OpenRouterApiError) {
      return NextResponse.json(
        { error: err.message, status: err.status },
        { status: err.status === 401 ? 401 : 502 },
      );
    }
    const message = err instanceof Error ? err.message : String(err);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
