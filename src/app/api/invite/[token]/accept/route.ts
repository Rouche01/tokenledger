import { desc, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";

import { db } from "@/db";
import { session as sessionTable } from "@/db/auth-schema";
import { auth } from "@/lib/auth";
import { acceptInvitation, InviteError } from "@/lib/auth/invitations";

const acceptSchema = z.object({
  name: z.string().trim().max(120).optional(),
  password: z.string().min(8, "Password must be at least 8 characters long."),
});

/**
 * POST /api/invite/[token]/accept — public invite acceptance endpoint.
 * Sets password (for new users) or verifies password (for existing users),
 * grants organization membership, signs the user in, and activates the invited org.
 */
export async function POST(
  req: Request,
  context: { params: Promise<{ token: string }> },
) {
  const { token } = await context.params;

  let json: unknown;
  try {
    json = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const parsed = acceptSchema.safeParse(json);
  if (!parsed.success) {
    const firstIssue = parsed.error.issues[0]?.message ?? "Invalid input";
    return NextResponse.json({ error: firstIssue }, { status: 400 });
  }

  try {
    const accepted = await acceptInvitation({
      token,
      name: parsed.data.name,
      password: parsed.data.password,
    });

    // Sign in through Better Auth so session cookies match standard /login behavior.
    const signInResponse = await auth.api.signInEmail({
      body: {
        email: accepted.email,
        password: parsed.data.password,
      },
      headers: req.headers,
      asResponse: true,
    });

    // Ensure the user's newest session points at the invited organization.
    const latestSession = db
      .select({ id: sessionTable.id })
      .from(sessionTable)
      .where(eq(sessionTable.userId, accepted.userId))
      .orderBy(desc(sessionTable.createdAt))
      .limit(1)
      .get();

    if (latestSession) {
      db.update(sessionTable)
        .set({ activeOrganizationId: accepted.organizationId })
        .where(eq(sessionTable.id, latestSession.id))
        .run();
    }

    const res = NextResponse.json({
      ok: true,
      organizationId: accepted.organizationId,
      organizationName: accepted.organizationName,
      role: accepted.role,
    });

    // Forward Better Auth Set-Cookie headers onto our response.
    const setCookies =
      typeof signInResponse.headers.getSetCookie === "function"
        ? signInResponse.headers.getSetCookie()
        : [];
    for (const cookie of setCookies) {
      res.headers.append("set-cookie", cookie);
    }

    return res;
  } catch (err) {
    if (err instanceof InviteError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    const message = err instanceof Error ? err.message : String(err);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
