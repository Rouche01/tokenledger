import { and, asc, eq } from "drizzle-orm";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { NextResponse } from "next/server";

import { db } from "@/db";
import { member, organization, session as sessionTable } from "@/db/auth-schema";

import type { AuthSession } from "./index";
import { getServerSession } from "./session";

export type ActiveOrgContext = {
  organizationId: string;
  userId: string;
  role: string;
  session: AuthSession;
};

export class OrgAuthError extends Error {
  readonly status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = "OrgAuthError";
    this.status = status;
  }
}

/**
 * Resolve the user's active organization from their Better Auth session,
 * verifying live membership in `member` and falling back to their earliest
 * organization if `activeOrganizationId` is unset or stale.
 */
export async function resolveActiveOrgForSession(
  authSession: AuthSession,
): Promise<{ organizationId: string; role: string } | null> {
  const userId = authSession.user.id;
  const activeOrgId = authSession.session.activeOrganizationId;

  if (activeOrgId) {
    const activeMembership = db
      .select({
        organizationId: member.organizationId,
        role: member.role,
      })
      .from(member)
      .where(
        and(
          eq(member.userId, userId),
          eq(member.organizationId, activeOrgId),
        ),
      )
      .limit(1)
      .get();

    if (activeMembership) {
      return activeMembership;
    }
  }

  const fallback = db
    .select({
      organizationId: member.organizationId,
      role: member.role,
    })
    .from(member)
    .where(eq(member.userId, userId))
    .orderBy(asc(member.createdAt))
    .limit(1)
    .get();

  if (!fallback) {
    return null;
  }

  // Persist fallback onto the session row so subsequent requests match.
  db.update(sessionTable)
    .set({ activeOrganizationId: fallback.organizationId })
    .where(eq(sessionTable.id, authSession.session.id))
    .run();

  return fallback;
}

export async function requireActiveOrg(
  hdrs?: Headers,
): Promise<ActiveOrgContext> {
  const authSession = await getServerSession(hdrs);
  if (!authSession) {
    throw new OrgAuthError("Unauthorized", 401);
  }
  const active = await resolveActiveOrgForSession(authSession);
  if (!active) {
    throw new OrgAuthError("No organization membership", 403);
  }
  return {
    organizationId: active.organizationId,
    userId: authSession.user.id,
    role: active.role,
    session: authSession,
  };
}

export async function requireActiveOrgForApi(
  req?: Request,
): Promise<
  | ({ ok: true } & ActiveOrgContext)
  | { ok: false; response: NextResponse }
> {
  try {
    const hdrs = req ? req.headers : await headers();
    const ctx = await requireActiveOrg(hdrs);
    return { ok: true, ...ctx };
  } catch (err) {
    if (err instanceof OrgAuthError) {
      return {
        ok: false,
        response: NextResponse.json(
          { error: err.message },
          { status: err.status },
        ),
      };
    }
    throw err;
  }
}

export async function requireActiveOrgForPage(): Promise<ActiveOrgContext> {
  const authSession = await getServerSession();
  if (!authSession) {
    redirect("/login");
  }
  const active = await resolveActiveOrgForSession(authSession);
  if (!active) {
    redirect("/login");
  }
  return {
    organizationId: active.organizationId,
    userId: authSession.user.id,
    role: active.role,
    session: authSession,
  };
}

/**
 * Default organization for CLI commands and single-org P1 ingest fallback
 * (per-org ingest secrets arrive in P2). Prefers slug `personal`, else earliest org.
 */
export function getDefaultOrganizationId(): string {
  const personal = db
    .select({ id: organization.id })
    .from(organization)
    .where(eq(organization.slug, "personal"))
    .limit(1)
    .get();
  if (personal) return personal.id;

  const first = db
    .select({ id: organization.id })
    .from(organization)
    .orderBy(asc(organization.createdAt))
    .limit(1)
    .get();
  if (first) return first.id;

  throw new Error(
    "No organization found in database. Run `npm run db:migrate` or `npm run auth:bootstrap-owner` first.",
  );
}

export function resolveOrganizationIdBySlug(slug: string): string {
  const normalized = slug.trim().toLowerCase();
  const row = db
    .select({ id: organization.id })
    .from(organization)
    .where(eq(organization.slug, normalized))
    .limit(1)
    .get();
  if (!row) {
    throw new Error(`Organization with slug "${slug}" not found.`);
  }
  return row.id;
}
