import { NextResponse } from "next/server";

/** Shared gate for ingest HTTP routes. No secret set → open (local dogfood). */
export function authorizeIngest(req: Request): NextResponse | null {
  const secret = process.env.TOKENLEDGER_INGEST_SECRET?.trim();
  if (!secret) return null;
  const auth = req.headers.get("authorization") ?? "";
  const header = req.headers.get("x-tokenledger-ingest-secret") ?? "";
  if (auth === `Bearer ${secret}` || header === secret) return null;
  return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
}
