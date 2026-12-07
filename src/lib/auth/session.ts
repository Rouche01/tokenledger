import { headers } from "next/headers";

import { auth, type AuthSession } from "./index";

export async function getServerSession(
  hdrs?: Headers,
): Promise<AuthSession | null> {
  const resolved = hdrs ?? (await headers());
  return auth.api.getSession({ headers: resolved });
}

/** Ensure post-login redirects stay on a safe same-origin relative path. */
export function sanitizeNextPath(raw: string | null | undefined): string {
  if (!raw) return "/";
  const trimmed = raw.trim();
  if (!trimmed.startsWith("/") || trimmed.startsWith("//")) return "/";
  if (trimmed === "/login" || trimmed.startsWith("/login?")) return "/";
  return trimmed;
}
