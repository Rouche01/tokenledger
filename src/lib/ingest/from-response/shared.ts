import type { CallSiteMeta, NormalizedIngest } from "./types";

export function asRecord(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  return value as Record<string, unknown>;
}

export function num(...candidates: unknown[]): number | null {
  for (const c of candidates) {
    if (typeof c === "number" && Number.isFinite(c)) return c;
    if (typeof c === "string" && c.trim() !== "") {
      const n = Number(c);
      if (Number.isFinite(n)) return n;
    }
  }
  return null;
}

export function str(...candidates: unknown[]): string | null {
  for (const c of candidates) {
    if (typeof c === "string" && c.trim()) return c.trim();
  }
  return null;
}

export function applyCallSite(
  base: Omit<NormalizedIngest, "project" | "source"> & {
    provider: string;
  },
  meta: CallSiteMeta,
): NormalizedIngest {
  return {
    ...base,
    provider: meta.provider?.trim() || base.provider,
    project: meta.project,
    keyLabel: meta.keyLabel ?? null,
    agent: meta.agent,
    feature: meta.feature,
    team: meta.team,
    customer: meta.customer,
    source: meta.source ?? "middleware",
    occurredAt: meta.occurredAt ?? base.occurredAt ?? new Date(),
    unitType: base.unitType ?? "tokens",
  };
}

export function requireResponseObject(
  res: unknown,
  adapter: string,
): Record<string, unknown> {
  const obj = asRecord(res);
  if (!obj) {
    throw new Error(
      `${adapter}: expected a response object, got ${res === null ? "null" : typeof res}`,
    );
  }
  return obj;
}
