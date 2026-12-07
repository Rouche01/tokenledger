import { eq } from "drizzle-orm";
import { BookOpen } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";

import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { db } from "@/db";
import { invitation, organization } from "@/db/auth-schema";

export const metadata: Metadata = {
  title: "Workspace Invitation · Tokenledger",
};

async function loadInvitation(token: string) {
  const row = await db
    .select({
      id: invitation.id,
      email: invitation.email,
      role: invitation.role,
      status: invitation.status,
      expiresAt: invitation.expiresAt,
      organizationName: organization.name,
    })
    .from(invitation)
    .innerJoin(organization, eq(invitation.organizationId, organization.id))
    .where(eq(invitation.id, token))
    .limit(1)
    .get();

  if (!row) return null;
  return {
    ...row,
    isExpired: row.expiresAt.getTime() <= Date.now(),
  };
}

async function InviteStatus({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  const row = await loadInvitation(token);
  const isExpired = row?.isExpired ?? false;
  const isPending = row != null && row.status === "pending" && !isExpired;

  return (
    <Card className="w-full max-w-md p-6">
      <CardHeader className="mb-4">
        <div className="mb-2 flex items-center gap-2 text-foreground">
          <span className="flex size-7 items-center justify-center rounded-md bg-secondary text-primary">
            <BookOpen className="size-4" />
          </span>
          <span className="text-sm font-semibold tracking-tight">
            Tokenledger
          </span>
        </div>
        <CardTitle className="text-lg">
          {isPending
            ? `Invitation to ${row.organizationName}`
            : "Invitation unavailable"}
        </CardTitle>
        <CardDescription>
          {!row
            ? "This invitation link is invalid or has been revoked."
            : isExpired
              ? "This invitation has expired. Ask an organization owner to issue a new invite."
              : row.status !== "pending"
                ? `This invitation is already ${row.status}.`
                : `You were invited as ${row.role ?? "member"} for ${row.email}.`}
        </CardDescription>
      </CardHeader>

      <CardContent className="flex flex-col gap-4">
        {isPending ? (
          <p className="rounded-md border border-border bg-secondary/50 px-3 py-2 text-xs text-muted-foreground">
            Self-serve password setup for invites is coming in the next phase
            (P3). If your account already exists, sign in below.
          </p>
        ) : null}

        <Link
          href="/login"
          className="inline-flex h-9 w-full items-center justify-center rounded-md bg-primary px-3 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
        >
          Go to sign in
        </Link>
      </CardContent>
    </Card>
  );
}

export default function InvitePage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  return (
    <main className="flex min-h-screen w-full items-center justify-center px-6 py-12">
      <Suspense
        fallback={
          <p className="text-sm text-muted-foreground">Checking invitation…</p>
        }
      >
        <InviteStatus params={params} />
      </Suspense>
    </main>
  );
}
