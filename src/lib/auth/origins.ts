const DEFAULT_AUTH_URL = "http://127.0.0.1:3000";

function normalizeOrigin(value: string): string {
  return value.trim().replace(/\/$/, "");
}

export function resolveBaseUrl(): string {
  const configured = process.env.BETTER_AUTH_URL?.trim();
  return configured ? normalizeOrigin(configured) : DEFAULT_AUTH_URL;
}

function parseTrustedOriginsEnv(raw: string | undefined): string[] {
  if (!raw) return [];
  return raw
    .split(",")
    .map(normalizeOrigin)
    .filter((origin) => origin.length > 0);
}

export function resolveTrustedOrigins(): string[] {
  const origins = new Set<string>([
    "http://127.0.0.1:3000",
    "http://localhost:3000",
    resolveBaseUrl(),
    ...parseTrustedOriginsEnv(process.env.BETTER_AUTH_TRUSTED_ORIGINS),
  ]);
  return Array.from(origins);
}
