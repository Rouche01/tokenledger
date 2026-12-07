import { BookOpen } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";

import { AcceptInviteForm } from "@/components/auth/accept-invite-form";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { getInvitationDetails } from "@/lib/auth/invitations";

export const metadata: Metadata = {
  title: "Workspace Invitation · Tokenledger",
};

async function InviteStatus({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  const row = getInvitationDetails(token);
  const isExpired = row?.isExpired ?? false;
  const isPending = row != null && row.status === "pending" && !isExpired;

  return (
    <Card className="w-full max-w-md p-6">
      <CardHeader className="mb-5">
        <div className="mb-2 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-foreground">
            <span className="flex size-7 items-center justify-center rounded-md bg-secondary text-primary">
              <BookOpen className="size-4" />
            </span>
            <span className="text-sm font-semibold tracking-tight">
              Tokenledger
            </span>
          </div>
          {isPending ? (
            <Badge variant="secondary" className="capitalize">
              {row.role}
            </Badge>
          ) : null}
        </div>
        <CardTitle className="text-lg">
          {isPending
            ? `Join ${row.organizationName}`
            : "Invitation unavailable"}
        </CardTitle>
        <CardDescription>
          {!row
            ? "This invitation link is invalid or has been revoked."
            : isExpired
              ? "This invitation has expired. Ask an organization owner to issue a new invite."
              : row.status !== "pending"
                ? `This invitation is already ${row.status}.`
                : `You were invited to ${row.organizationName} as ${row.role}.`}
        </CardDescription>
      </CardHeader>

      <CardContent className="flex flex-col gap-4">
        {isPending ? (
          <AcceptInviteForm
            token={row.id}
            email={row.email}
            organizationName={row.organizationName}
            existingUser={row.existingUser}
          />
        ) : (
          <Link
            href="/login"
            className="inline-flex h-9 w-full items-center justify-center rounded-md bg-primary px-3 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            Go to sign in
          </Link>
        )}

        {isPending ? (
          <p className="text-center text-xs text-muted-foreground">
            Already accepted?{" "}
            <Link href="/login" className="font-medium text-primary hover:underline">
              Sign in
            </Link>
          </p>
        ) : null}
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
