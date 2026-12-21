import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { nextCookies } from "better-auth/next-js";
import { organization } from "better-auth/plugins";
import { asc, eq } from "drizzle-orm";

import { db } from "@/db";
import * as authSchema from "@/db/auth-schema";

import { resolveBaseUrl, resolveTrustedOrigins } from "./origins";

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
