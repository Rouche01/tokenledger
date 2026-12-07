import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { nextCookies } from "better-auth/next-js";
import { organization } from "better-auth/plugins";
import { asc, eq } from "drizzle-orm";

import { db } from "@/db";
import * as authSchema from "@/db/auth-schema";

const DEFAULT_AUTH_URL = "http://127.0.0.1:3000";

function resolveBaseUrl(): string {
  const configured = process.env.BETTER_AUTH_URL?.trim();
  return configured ? configured.replace(/\/$/, "") : DEFAULT_AUTH_URL;
}

function resolveTrustedOrigins(): string[] {
  const origins = new Set<string>([
    "http://127.0.0.1:3000",
    "http://localhost:3000",
    resolveBaseUrl(),
  ]);
  return Array.from(origins);
}

export const auth = betterAuth({
  baseURL: resolveBaseUrl(),
  secret: process.env.BETTER_AUTH_SECRET?.trim() || undefined,
  trustedOrigins: resolveTrustedOrigins(),
  database: drizzleAdapter(db, {
    provider: "sqlite",
    schema: {
      user: authSchema.user,
      session: authSchema.session,
      account: authSchema.account,
      verification: authSchema.verification,
      organization: authSchema.organization,
      member: authSchema.member,
      invitation: authSchema.invitation,
    },
  }),
  emailAndPassword: {
    enabled: true,
    /** Invite-only: public self-serve registration is disabled. */
    disableSignUp: true,
  },
  databaseHooks: {
    session: {
      create: {
        before: async (sessionData) => {
          if (sessionData.activeOrganizationId) {
            return { data: sessionData };
          }
          const membership = await db
            .select({ organizationId: authSchema.member.organizationId })
            .from(authSchema.member)
            .where(eq(authSchema.member.userId, sessionData.userId))
            .orderBy(asc(authSchema.member.createdAt))
            .limit(1)
            .get();

          return {
            data: {
              ...sessionData,
              activeOrganizationId: membership?.organizationId ?? null,
            },
          };
        },
      },
    },
  },
  plugins: [
    organization({
      allowUserToCreateOrganization: false,
    }),
    nextCookies(),
  ],
});

export type AuthSession = typeof auth.$Infer.Session;
