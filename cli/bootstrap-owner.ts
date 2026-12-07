/**
 * Bootstrap the initial owner user, default organization, and owner membership.
 * Works with public signup disabled (`emailAndPassword.disableSignUp: true`).
 *
 *   npm run auth:bootstrap-owner -- --email you@example.com --password 'change-me-now'
 *   npm run auth:bootstrap-owner -- --email you@example.com --password 'change-me-now' \
 *     --name "Richard" --org "Personal" --slug personal
 */
import crypto from "node:crypto";
import { and, eq } from "drizzle-orm";

import { db } from "../src/db";
import { account, member, organization, user } from "../src/db/auth-schema";
import { auth } from "../src/lib/auth";

function flag(name: string): boolean {
  return process.argv.slice(2).includes(name);
}

function arg(name: string): string | undefined {
  const argv = process.argv.slice(2);
  const eqFlag = argv.find((a) => a.startsWith(`${name}=`));
  if (eqFlag) return eqFlag.slice(name.length + 1);
  const i = argv.indexOf(name);
  if (i >= 0 && argv[i + 1] && !argv[i + 1]!.startsWith("--")) {
    return argv[i + 1];
  }
  return undefined;
}

function normalizeSlug(raw: string): string {
  const slug = raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, "-")
    .replace(/^-+|-+$/g, "");
  if (!slug) {
    throw new Error(`Invalid organization slug: "${raw}"`);
  }
  return slug;
}

function usage(): never {
  console.error(`Usage:
  npm run auth:bootstrap-owner -- --email <email> --password <password> [options]

Options:
  --email <email>       Owner email address (required)
  --password <pass>     Password, min 8 characters (required)
  --name <name>         Display name (default: email local-part)
  --org <name>          Organization name (default: Personal)
  --slug <slug>         Organization slug (default: personal)
  --reset-password      Update password if the user already exists
`);
  process.exit(1);
}

async function main() {
  if (flag("--help") || flag("-h")) usage();

  const rawEmail = arg("--email")?.trim();
  const password = arg("--password");
  if (!rawEmail || !password) usage();

  const email = rawEmail.toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new Error(`Invalid email address: ${rawEmail}`);
  }
  if (password.length < 8) {
    throw new Error("Password must be at least 8 characters long.");
  }

  const name = arg("--name")?.trim() || email.split("@")[0] || "Owner";
  const orgName = arg("--org")?.trim() || "Personal";
  const orgSlug = normalizeSlug(arg("--slug") ?? "personal");
  const resetPassword = flag("--reset-password");

  const ctx = await auth.$context;

  let existingUser = await db
    .select()
    .from(user)
    .where(eq(user.email, email))
    .limit(1)
    .get();

  let userCreated = false;
  let passwordUpdated = false;

  if (!existingUser) {
    const passwordHash = await ctx.password.hash(password);
    const created = await ctx.internalAdapter.createUser(
      {
        email,
        name,
        emailVerified: true,
      },
      { method: "email-password" },
    );
    if (!created) {
      throw new Error("Failed to create owner user.");
    }
    await ctx.internalAdapter.linkAccount({
      userId: created.id,
      providerId: "credential",
      accountId: created.id,
      password: passwordHash,
    });
    existingUser = await db
      .select()
      .from(user)
      .where(eq(user.id, created.id))
      .limit(1)
      .get();
    userCreated = true;
  } else {
    const credAccount = await db
      .select()
      .from(account)
      .where(
        and(
          eq(account.userId, existingUser.id),
          eq(account.providerId, "credential"),
        ),
      )
      .limit(1)
      .get();

    if (!credAccount) {
      const passwordHash = await ctx.password.hash(password);
      await ctx.internalAdapter.linkAccount({
        userId: existingUser.id,
        providerId: "credential",
        accountId: existingUser.id,
        password: passwordHash,
      });
      passwordUpdated = true;
    } else if (resetPassword) {
      const passwordHash = await ctx.password.hash(password);
      await db
        .update(account)
        .set({ password: passwordHash, updatedAt: new Date() })
        .where(eq(account.id, credAccount.id));
      passwordUpdated = true;
    }
  }

  if (!existingUser) {
    throw new Error("Could not load bootstrapped user.");
  }

  let existingOrg = await db
    .select()
    .from(organization)
    .where(eq(organization.slug, orgSlug))
    .limit(1)
    .get();

  let orgCreated = false;
  if (!existingOrg) {
    const id = crypto.randomUUID();
    await db.insert(organization).values({
      id,
      name: orgName,
      slug: orgSlug,
    });
    existingOrg = await db
      .select()
      .from(organization)
      .where(eq(organization.id, id))
      .limit(1)
      .get();
    orgCreated = true;
  }

  if (!existingOrg) {
    throw new Error("Could not load bootstrapped organization.");
  }

  const existingMember = await db
    .select()
    .from(member)
    .where(
      and(
        eq(member.organizationId, existingOrg.id),
        eq(member.userId, existingUser.id),
      ),
    )
    .limit(1)
    .get();

  let membershipCreated = false;
  if (!existingMember) {
    await db.insert(member).values({
      id: crypto.randomUUID(),
      organizationId: existingOrg.id,
      userId: existingUser.id,
      role: "owner",
    });
    membershipCreated = true;
  } else if (existingMember.role !== "owner") {
    await db
      .update(member)
      .set({ role: "owner" })
      .where(eq(member.id, existingMember.id));
  }

  console.log(
    JSON.stringify(
      {
        ok: true,
        user: {
          id: existingUser.id,
          email: existingUser.email,
          name: existingUser.name,
          created: userCreated,
          passwordUpdated,
        },
        organization: {
          id: existingOrg.id,
          name: existingOrg.name,
          slug: existingOrg.slug,
          created: orgCreated,
        },
        membership: {
          role: "owner",
          created: membershipCreated,
        },
      },
      null,
      2,
    ),
  );
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exitCode = 1;
});
