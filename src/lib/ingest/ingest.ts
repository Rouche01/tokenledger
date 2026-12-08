import { createHash, randomUUID } from "node:crypto";
import { and, eq } from "drizzle-orm";

import { db } from "@/db";
import {
  providers,
  UNIT_TYPES,
  USAGE_OUTCOMES,
  type UnitType,
  type UsageOutcome,
  type UsageTags,
} from "@/db/schema";
import { mergeTags } from "@/db/tags";
import { getDefaultOrganizationId } from "@/lib/auth/org";
import { upsertUsageEvent } from "@/lib/providers/shared";

import {
  PROVIDER_DEFAULT_PROJECT,
  resolveProjectPreset,
} from "./defaults";
import { estimateCostUsd } from "./pricing";

export type IngestEventInput = {
  /** Target organization; defaults to the personal org until P2 per-org secrets. */
  organizationId?: string | null;
  provider: string;
  model?: string | null;
  costUsd?: number | null;
  occurredAt?: string | Date | null;
  inputTokens?: number | null;
  outputTokens?: number | null;
  unitType?: UnitType | null;
  units?: number | null;
  externalId?: string | null;
  /** Optional provider key_label to pull connection defaultTags. */
  keyLabel?: string | null;
  tags?: UsageTags | null;
  /** Shorthand → tags.project via PROJECT_PRESETS. */
  project?: string | null;
  source?: string | null;
  agent?: string | null;
  feature?: string | null;
  team?: string | null;
  customer?: string | null;
  /** Default ok. Use error for failed provider calls (cost forced to 0). */
  outcome?: UsageOutcome | null;
  errorCode?: string | null;
  httpStatus?: number | null;
};

export type IngestEventResult = {
  organizationId: string;
  provider: string;
  externalId: string;
  costUsd: number;
  model: string | null;
  tags: UsageTags;
  providerId: number | null;
  outcome: UsageOutcome;
  errorCode: string | null;
  httpStatus: number | null;
};

function parseOccurredAt(value: string | Date | null | undefined): Date {
  if (!value) return new Date();
  if (value instanceof Date) {
    if (Number.isNaN(value.getTime())) throw new Error("Invalid occurredAt");
    return value;
  }
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) throw new Error(`Invalid occurredAt: ${value}`);
  return d;
}

function ensureExternalId(
  provider: string,
  externalId: string | null | undefined,
  seed: unknown,
): string {
  if (externalId?.trim()) return externalId.trim();
  const hash = createHash("sha256")
    .update(JSON.stringify(seed))
    .digest("hex")
    .slice(0, 16);
  return `ingest:${provider}:${hash}:${randomUUID().slice(0, 8)}`;
}

function findProvider(
  organizationId: string,
  slug: string,
  keyLabel?: string | null,
) {
  const label = keyLabel ?? "";
  const exact = db
    .select()
    .from(providers)
    .where(
      and(
        eq(providers.organizationId, organizationId),
        eq(providers.slug, slug),
        eq(providers.keyLabel, label),
      ),
    )
    .get();
  if (exact) return exact;
  if (label !== "") {
    return db
      .select()
      .from(providers)
      .where(
        and(
          eq(providers.organizationId, organizationId),
          eq(providers.slug, slug),
          eq(providers.keyLabel, ""),
        ),
      )
      .get();
  }
  return db
    .select()
    .from(providers)
    .where(
      and(
        eq(providers.organizationId, organizationId),
        eq(providers.slug, slug),
      ),
    )
    .get();
}

export function ingestEvent(input: IngestEventInput): IngestEventResult {
  const provider = input.provider.trim().toLowerCase();
  if (!provider) throw new Error("provider is required");

  const organizationId =
    input.organizationId?.trim() || getDefaultOrganizationId();

  const connection = findProvider(organizationId, provider, input.keyLabel);
  const providerFallbackProject = PROVIDER_DEFAULT_PROJECT[provider];

  // Defaults → connection → presets → explicit fields → tags object (last wins)
  const tags = mergeTags(
    mergeTags(
      mergeTags(
        providerFallbackProject ? { project: providerFallbackProject } : {},
        connection?.defaultTagsJson,
      ),
      resolveProjectPreset(input.project ?? undefined),
    ),
    mergeTags(
      {
        source: input.source ?? undefined,
        agent: input.agent ?? undefined,
        feature: input.feature ?? undefined,
        team: input.team ?? undefined,
        customer: input.customer ?? undefined,
      },
      {
        ...(input.tags ?? {}),
        source: input.source ?? input.tags?.source ?? "cli",
        ...(input.project
          ? resolveProjectPreset(input.project)
          : input.tags?.project
            ? { project: input.tags.project }
            : {}),
      },
    ),
  );

  const model = input.model ?? null;
  const inputTokens = input.inputTokens ?? null;
  const outputTokens = input.outputTokens ?? null;

  const rawOutcome = input.outcome?.trim().toLowerCase();
  let outcome: UsageOutcome = "ok";
  if (rawOutcome) {
    if (!(USAGE_OUTCOMES as readonly string[]).includes(rawOutcome)) {
      throw new Error(`Invalid outcome: ${input.outcome}`);
    }
    outcome = rawOutcome as UsageOutcome;
  }

  const isError = outcome === "error";
  const errorCode = input.errorCode?.trim() || null;
  const httpStatus =
    input.httpStatus != null && Number.isFinite(Number(input.httpStatus))
      ? Math.trunc(Number(input.httpStatus))
      : null;

  const unitType: UnitType =
    input.unitType && (UNIT_TYPES as readonly string[]).includes(input.unitType)
      ? input.unitType
      : isError
        ? "request"
        : "tokens";
  const units = input.units ?? (isError ? 1 : null);

  let costUsd: number;
  if (isError) {
    costUsd = 0;
  } else if (input.costUsd == null || Number.isNaN(Number(input.costUsd))) {
    // Prefer provider-reported cost. Else estimate from public rates; else 0
    // (unknown — not “free”). See contract pricing note.
    costUsd =
      estimateCostUsd({
        model,
        inputTokens,
        outputTokens,
        unitType,
        units,
      }) ?? 0;
  } else {
    costUsd = Number(input.costUsd);
  }

  const occurredAt = parseOccurredAt(input.occurredAt);
  const externalId = ensureExternalId(provider, input.externalId, {
    provider,
    model,
    costUsd,
    outcome,
    errorCode,
    httpStatus,
    occurredAt: occurredAt.toISOString(),
    inputTokens,
    outputTokens,
    tags,
  });

  upsertUsageEvent({
    organizationId,
    providerSlug: provider,
    providerId: connection?.id ?? null,
    model,
    costUsd,
    occurredAt,
    inputTokens,
    outputTokens,
    unitType,
    units,
    externalId,
    tags,
    outcome,
    errorCode,
    httpStatus,
  });

  return {
    organizationId,
    provider,
    externalId,
    costUsd,
    model,
    tags,
    providerId: connection?.id ?? null,
    outcome,
    errorCode,
    httpStatus,
  };
}

export function ingestEvents(events: IngestEventInput[]): IngestEventResult[] {
  return events.map((e) => ingestEvent(e));
}
