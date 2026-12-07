import crypto from "node:crypto";
import { and, asc, desc, eq } from "drizzle-orm";

import { db } from "@/db";
import {
  account,
  invitation,
  member,
  organization,
  user,
} from "@/db/auth-schema";
import { auth } from "@/lib/auth";

export const INVITE_ROLES = ["member", "admin"] as const;
export type InviteRole = (typeof INVITE_ROLES)[number];

const INVITE_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days

export class InviteError extends Error {
  readonly status: number;

  constructor(message: string, status = 400) {
    super(message);
    this.name = "InviteError";
    this.status = status;
  }
}

export type OrgMemberRow = {
  id: string;
  userId: string;
  name: string;
  email: string;
  role: string;
  createdAt: Date;
};

export type OrgInvitationRow = {
  id: string;
  email: string;
  role: string;
  status: string;
  expiresAt: Date;
  createdAt: Date;
};

export type InvitationDetail = {
  id: string;
  organizationId: string;
  organizationName: string;
  organizationSlug: string;
  email: string;
  role: string;
  status: string;
  expiresAt: Date;
  isExpired: boolean;
  existingUser: boolean;
};

function normalizeEmail(raw: string): string {
  const email = raw.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new InviteError("Enter a valid email address.", 400);
  }
  return email;
}

/** List current organization members and active (non-expired) pending invitations. */
export function listOrgMembersAndInvites(organizationId: string): {
  members: OrgMemberRow[];
  invitations: OrgInvitationRow[];
} {
  const members = db
    .select({
      id: member.id,
      userId: member.userId,
      name: user.name,
      email: user.email,
      role: member.role,
      createdAt: member.createdAt,
    })
    .from(member)
    .innerJoin(user, eq(member.userId, user.id))
    .where(eq(member.organizationId, organizationId))
    .orderBy(asc(member.createdAt))
    .all();

  const now = Date.now();
  const pendingRows = db
    .select({
      id: invitation.id,
      email: invitation.email,
      role: invitation.role,
      status: invitation.status,
      expiresAt: invitation.expiresAt,
      createdAt: invitation.createdAt,
    })
    .from(invitation)
    .where(
      and(
        eq(invitation.organizationId, organizationId),
        eq(invitation.status, "pending"),
      ),
    )
    .orderBy(desc(invitation.createdAt))
    .all();

  const invitations: OrgInvitationRow[] = pendingRows
    .filter((row) => row.expiresAt.getTime() > now)
    .map((row) => ({
      id: row.id,
      email: row.email,
      role: row.role ?? "member",
      status: row.status,
      expiresAt: row.expiresAt,
      createdAt: row.createdAt,
    }));

  return { members, invitations };
}

/** Create a 7-day invitation token for an organization (owner/admin only). */
export function createOrgInvitation(input: {
  organizationId: string;
  inviterId: string;
  email: string;
  role: InviteRole;
}): OrgInvitationRow {
  const email = normalizeEmail(input.email);
  const role: InviteRole = INVITE_ROLES.includes(input.role)
    ? input.role
    : "member";

  // Reject if email is already a member of this organization.
  const existingMember = db
    .select({ memberId: member.id })
    .from(member)
    .innerJoin(user, eq(member.userId, user.id))
    .where(
      and(
        eq(member.organizationId, input.organizationId),
        eq(user.email, email),
      ),
    )
    .limit(1)
    .get();

  if (existingMember) {
    throw new InviteError(
      `${email} is already a member of this organization.`,
      409,
    );
  }

  // Cancel any earlier pending invitations for the same (org, email) so only one link is live.
  db.update(invitation)
    .set({ status: "canceled" })
    .where(
      and(
        eq(invitation.organizationId, input.organizationId),
        eq(invitation.email, email),
        eq(invitation.status, "pending"),
      ),
    )
    .run();

  const now = new Date();
  const expiresAt = new Date(now.getTime() + INVITE_TTL_MS);
  const id = `tok_${crypto.randomBytes(24).toString("base64url")}`;

  db.insert(invitation)
    .values({
      id,
      organizationId: input.organizationId,
      email,
      role,
      status: "pending",
      expiresAt,
      createdAt: now,
      inviterId: input.inviterId,
    })
    .run();

  return {
    id,
    email,
    role,
    status: "pending",
    expiresAt,
    createdAt: now,
  };
}

/** Revoke a pending invitation belonging to `organizationId`. */
export function revokeOrgInvitation(input: {
  organizationId: string;
  invitationId: string;
}): boolean {
  const result = db
    .update(invitation)
    .set({ status: "canceled" })
    .where(
      and(
        eq(invitation.id, input.invitationId),
        eq(invitation.organizationId, input.organizationId),
        eq(invitation.status, "pending"),
      ),
    )
    .run();

  return result.changes > 0;
}

/** Load public invitation metadata for `/invite/[token]`. */
export function getInvitationDetails(token: string): InvitationDetail | null {
  const trimmed = token.trim();
  if (!trimmed) return null;

  const row = db
    .select({
      id: invitation.id,
      organizationId: invitation.organizationId,
      organizationName: organization.name,
      organizationSlug: organization.slug,
      email: invitation.email,
      role: invitation.role,
      status: invitation.status,
      expiresAt: invitation.expiresAt,
    })
    .from(invitation)
    .innerJoin(organization, eq(invitation.organizationId, organization.id))
    .where(eq(invitation.id, trimmed))
    .limit(1)
    .get();

  if (!row) return null;

  const existing = db
    .select({ id: user.id })
    .from(user)
    .where(eq(user.email, row.email.toLowerCase()))
    .limit(1)
    .get();

  return {
    id: row.id,
    organizationId: row.organizationId,
    organizationName: row.organizationName,
    organizationSlug: row.organizationSlug,
    email: row.email,
    role: row.role ?? "member",
    status: row.status,
    expiresAt: row.expiresAt,
    isExpired: row.expiresAt.getTime() <= Date.now(),
    existingUser: Boolean(existing),
  };
}

/**
 * Accept a pending invitation:
 * - New user: creates user + credential password account (works with public signup disabled).
 * - Existing user: verifies their existing password before adding org membership.
 * Marks the invitation accepted and ensures membership in the invited org.
 */
export async function acceptInvitation(input: {
  token: string;
  name?: string;
  password: string;
}): Promise<{
  userId: string;
  email: string;
  organizationId: string;
  organizationName: string;
  role: string;
}> {
  const detail = getInvitationDetails(input.token);
  if (!detail) {
    throw new InviteError("This invitation link is invalid.", 404);
  }
  if (detail.status !== "pending") {
    throw new InviteError(`This invitation is already ${detail.status}.`, 410);
  }
  if (detail.isExpired) {
    db.update(invitation)
      .set({ status: "expired" })
      .where(eq(invitation.id, detail.id))
      .run();
    throw new InviteError(
      "This invitation has expired. Ask an organization owner to issue a new invite.",
      410,
    );
  }

  const password = input.password;
  if (!password || password.length < 8) {
    throw new InviteError("Password must be at least 8 characters long.", 400);
  }

  const email = detail.email.toLowerCase();
  const ctx = await auth.$context;

  let existingUser = db
    .select({ id: user.id, email: user.email, name: user.name })
    .from(user)
    .where(eq(user.email, email))
    .limit(1)
    .get();

  if (existingUser) {
    const cred = db
      .select({ id: account.id, password: account.password })
      .from(account)
      .where(
        and(
          eq(account.userId, existingUser.id),
          eq(account.providerId, "credential"),
        ),
      )
      .limit(1)
      .get();

    if (!cred?.password) {
      throw new InviteError(
        "This email already exists without a password credential. Contact an administrator.",
        409,
      );
    }

    const valid = await ctx.password.verify({
      hash: cred.password,
      password,
    });
    if (!valid) {
      throw new InviteError(
        "An account with this email already exists. Enter your existing password to accept this invitation.",
        401,
      );
    }
  } else {
    const displayName =
      input.name?.trim() || email.split("@")[0] || "Member";
    const passwordHash = await ctx.password.hash(password);
    const created = await ctx.internalAdapter.createUser(
      {
        email,
        name: displayName,
        emailVerified: true,
      },
      { method: "email-password" },
    );
    if (!created) {
      throw new InviteError("Could not create user account.", 500);
    }
    await ctx.internalAdapter.linkAccount({
      userId: created.id,
      providerId: "credential",
      accountId: created.id,
      password: passwordHash,
    });
    existingUser = {
      id: created.id,
      email: created.email,
      name: created.name,
    };
  }

  const existingMembership = db
    .select({ id: member.id })
    .from(member)
    .where(
      and(
        eq(member.organizationId, detail.organizationId),
        eq(member.userId, existingUser.id),
      ),
    )
    .limit(1)
    .get();

  if (!existingMembership) {
    db.insert(member)
      .values({
        id: crypto.randomUUID(),
        organizationId: detail.organizationId,
        userId: existingUser.id,
        role: detail.role,
      })
      .run();
  }

  db.update(invitation)
    .set({ status: "accepted" })
    .where(eq(invitation.id, detail.id))
    .run();

  return {
    userId: existingUser.id,
    email,
    organizationId: detail.organizationId,
    organizationName: detail.organizationName,
    role: detail.role,
  };
}
