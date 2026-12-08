import { sql } from "drizzle-orm";
import {
  index,
  integer,
  real,
  sqliteTable,
  text,
  uniqueIndex,
} from "drizzle-orm/sqlite-core";

import { organization } from "./auth-schema";

/** Canonical unit for a spend row — tokens-only is not enough (Fal / Replicate / Jina). */
export const UNIT_TYPES = [
  "tokens",
  "image",
  "request",
  "embed",
  "search",
] as const;
export type UnitType = (typeof UNIT_TYPES)[number];

/** Spend vs failed provider call. Errors stay out of money totals. */
export const USAGE_OUTCOMES = ["ok", "error"] as const;
export type UsageOutcome = (typeof USAGE_OUTCOMES)[number];

export const BUDGET_SCOPES = ["global", "provider", "tag"] as const;
export type BudgetScope = (typeof BUDGET_SCOPES)[number];

export const BUDGET_PERIODS = ["monthly", "weekly", "daily"] as const;
export type BudgetPeriod = (typeof BUDGET_PERIODS)[number];

export const ALERT_KINDS = [
  "budget",
  "low_balance",
  "spike",
  "provider_error",
] as const;
export type AlertKind = (typeof ALERT_KINDS)[number];

export const ALERT_CHANNELS = [
  "telegram",
  "webhook",
  "email",
  "discord",
] as const;
export type AlertChannel = (typeof ALERT_CHANNELS)[number];

/** How a balance row was recorded — manual seeds use seed-minus-spend. */
export const BALANCE_SOURCES = ["api", "manual"] as const;
export type BalanceSource = (typeof BALANCE_SOURCES)[number];

/**
 * Freeform tags on usage. Indie-first keys are first-class hot columns;
 * Wedge B keys (feature / team / customer) live here too from day one.
 */
export type UsageTags = {
  source?: string;
  project?: string;
  agent?: string;
  feature?: string;
  team?: string;
  customer?: string;
  [key: string]: string | undefined;
};

const nowMs = sql`(cast(unixepoch('subsecond') * 1000 as integer))`;

/** Connected AI / paid API accounts. */
export const providers = sqliteTable(
  "providers",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    /** Stable slug: openrouter | openai | anthropic | gemini | fal | … */
    slug: text("slug").notNull(),
    displayName: text("display_name").notNull(),
    /** AES-GCM ciphertext of the API key (base64), or null for local/Ollama. */
    encryptedApiKey: text("encrypted_api_key"),
    /** Optional key id / label for mapping default tags. Empty = primary key for slug. */
    keyLabel: text("key_label").notNull().default(""),
    /** Default tags applied when sync rows lack tags (JSON UsageTags). */
    defaultTagsJson: text("default_tags_json", { mode: "json" })
      .$type<UsageTags>()
      .notNull()
      .default({}),
    lastSyncAt: integer("last_sync_at", { mode: "timestamp_ms" }),
    lastSyncError: text("last_sync_error"),
    /** Last successful sync diagnostics (management key, rollup fallback, …). */
    lastSyncMetaJson: text("last_sync_meta_json", { mode: "json" }).$type<{
      isManagementKey?: boolean;
      usedKeyDailyFallback?: boolean;
      activityRows?: number;
      usageDaily?: number;
      usageMonthly?: number;
      costRows?: number;
      daysSynced?: number;
      mode?: string;
      note?: string;
      [key: string]: unknown;
    }>(),
    createdAt: integer("created_at", { mode: "timestamp_ms" })
      .notNull()
      .default(nowMs),
    updatedAt: integer("updated_at", { mode: "timestamp_ms" })
      .notNull()
      .default(nowMs),
  },
  (t) => [
    uniqueIndex("providers_org_slug_key_label_uidx").on(
      t.organizationId,
      t.slug,
      t.keyLabel,
    ),
    index("providers_organization_id_idx").on(t.organizationId),
  ],
);

/** Canonical spend / usage row. */
export const usageEvents = sqliteTable(
  "usage_events",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    providerId: integer("provider_id").references(() => providers.id, {
      onDelete: "set null",
    }),
    provider: text("provider").notNull(),
    model: text("model"),
    costUsd: real("cost_usd").notNull().default(0),
    occurredAt: integer("occurred_at", { mode: "timestamp_ms" }).notNull(),
    inputTokens: integer("input_tokens"),
    outputTokens: integer("output_tokens"),
    unitType: text("unit_type").$type<UnitType>().notNull().default("tokens"),
    units: real("units"),
    /** Idempotency key from provider sync or client ingest. */
    externalId: text("external_id"),
    /** ok = billed/attempted spend; error = failed provider call (cost forced 0). */
    outcome: text("outcome").$type<UsageOutcome>().notNull().default("ok"),
    /** Provider error type when outcome=error (e.g. not_found_error). */
    errorCode: text("error_code"),
    httpStatus: integer("http_status"),
    tagsJson: text("tags_json", { mode: "json" })
      .$type<UsageTags>()
      .notNull()
      .default({}),
    /** Denormalized hot tags for indexed filters (indie + Wedge B). */
    tagSource: text("tag_source"),
    tagProject: text("tag_project"),
    tagAgent: text("tag_agent"),
    tagFeature: text("tag_feature"),
    tagTeam: text("tag_team"),
    tagCustomer: text("tag_customer"),
    createdAt: integer("created_at", { mode: "timestamp_ms" })
      .notNull()
      .default(nowMs),
  },
  (t) => [
    uniqueIndex("usage_events_org_provider_external_uidx").on(
      t.organizationId,
      t.provider,
      t.externalId,
    ),
    index("usage_events_org_occurred_idx").on(t.organizationId, t.occurredAt),
    index("usage_events_org_provider_occurred_idx").on(
      t.organizationId,
      t.provider,
      t.occurredAt,
    ),
    index("usage_events_org_outcome_occurred_idx").on(
      t.organizationId,
      t.outcome,
      t.occurredAt,
    ),
    index("usage_events_org_tag_project_idx").on(
      t.organizationId,
      t.tagProject,
    ),
    index("usage_events_org_tag_source_idx").on(t.organizationId, t.tagSource),
    index("usage_events_org_tag_feature_idx").on(
      t.organizationId,
      t.tagFeature,
    ),
  ],
);

/** Latest prepaid / credit reading per provider connection. */
export const balances = sqliteTable(
  "balances",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    providerId: integer("provider_id")
      .notNull()
      .references(() => providers.id, { onDelete: "cascade" }),
    balanceUsd: real("balance_usd"),
    /** Raw provider units when not USD (e.g. credits). */
    balanceRaw: real("balance_raw"),
    currency: text("currency").notNull().default("USD"),
    /** api = live provider wallet; manual = seed for seed-minus-spend. */
    source: text("source").$type<BalanceSource>().notNull().default("api"),
    observedAt: integer("observed_at", { mode: "timestamp_ms" }).notNull(),
    createdAt: integer("created_at", { mode: "timestamp_ms" })
      .notNull()
      .default(nowMs),
  },
  (t) => [
    index("balances_org_provider_observed_idx").on(
      t.organizationId,
      t.providerId,
      t.observedAt,
    ),
  ],
);

export const budgets = sqliteTable(
  "budgets",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    scope: text("scope").$type<BudgetScope>().notNull().default("global"),
    /** When scope=provider: provider slug. When scope=tag: "key=value". */
    scopeValue: text("scope_value"),
    amountUsd: real("amount_usd").notNull(),
    period: text("period").$type<BudgetPeriod>().notNull().default("monthly"),
    /** JSON number[] e.g. [50, 80, 100] */
    thresholdsJson: text("thresholds_json", { mode: "json" })
      .$type<number[]>()
      .notNull()
      .default([50, 80, 100]),
    enabled: integer("enabled", { mode: "boolean" }).notNull().default(true),
    createdAt: integer("created_at", { mode: "timestamp_ms" })
      .notNull()
      .default(nowMs),
    updatedAt: integer("updated_at", { mode: "timestamp_ms" })
      .notNull()
      .default(nowMs),
  },
  (t) => [
    index("budgets_org_scope_idx").on(t.organizationId, t.scope, t.scopeValue),
  ],
);

export const alertRules = sqliteTable(
  "alert_rules",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    kind: text("kind").$type<AlertKind>().notNull(),
    channel: text("channel").$type<AlertChannel>().notNull().default("telegram"),
    /**
     * Channel-specific destination:
     * - telegram: chat id
     * - webhook/discord: URL
     * - email: address
     */
    target: text("target").notNull(),
    /** Optional link to a budget for kind=budget. */
    budgetId: integer("budget_id").references(() => budgets.id, {
      onDelete: "cascade",
    }),
    /**
     * Kind-specific config:
     * - low_balance: floorUsd, optional provider slug
     * - spike: multiplier, windowDays
     * - provider_error: minCount, windowHours
     */
    configJson: text("config_json", { mode: "json" })
      .$type<Record<string, unknown>>()
      .notNull()
      .default({}),
    enabled: integer("enabled", { mode: "boolean" }).notNull().default(true),
    createdAt: integer("created_at", { mode: "timestamp_ms" })
      .notNull()
      .default(nowMs),
    updatedAt: integer("updated_at", { mode: "timestamp_ms" })
      .notNull()
      .default(nowMs),
  },
  (t) => [index("alert_rules_organization_id_idx").on(t.organizationId)],
);

export const alertDeliveries = sqliteTable(
  "alert_deliveries",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    ruleId: integer("rule_id")
      .notNull()
      .references(() => alertRules.id, { onDelete: "cascade" }),
    /** Dedup key e.g. budget:1:2026-11:80 */
    fingerprint: text("fingerprint").notNull(),
    payloadJson: text("payload_json", { mode: "json" })
      .$type<Record<string, unknown>>()
      .notNull()
      .default({}),
    deliveredAt: integer("delivered_at", { mode: "timestamp_ms" }).notNull(),
    status: text("status").notNull().default("sent"),
    error: text("error"),
  },
  (t) => [
    uniqueIndex("alert_deliveries_org_fingerprint_uidx").on(
      t.organizationId,
      t.fingerprint,
    ),
    index("alert_deliveries_rule_delivered_idx").on(t.ruleId, t.deliveredAt),
  ],
);

/** Per-organization machine bearer secret for HTTP ingest (SHA-256 hash only). */
export const orgIngestSecrets = sqliteTable(
  "org_ingest_secrets",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    /** SHA-256 hex digest of the raw bearer secret. */
    secretHash: text("secret_hash").notNull(),
    /** Non-sensitive display prefix (e.g. tl_ing_a1b2c3d4). */
    secretPrefix: text("secret_prefix").notNull(),
    createdAt: integer("created_at", { mode: "timestamp_ms" })
      .notNull()
      .default(nowMs),
    rotatedAt: integer("rotated_at", { mode: "timestamp_ms" })
      .notNull()
      .default(nowMs),
    lastUsedAt: integer("last_used_at", { mode: "timestamp_ms" }),
  },
  (t) => [
    uniqueIndex("org_ingest_secrets_org_uidx").on(t.organizationId),
    uniqueIndex("org_ingest_secrets_hash_uidx").on(t.secretHash),
  ],
);

export type Provider = typeof providers.$inferSelect;
export type NewProvider = typeof providers.$inferInsert;
export type UsageEvent = typeof usageEvents.$inferSelect;
export type NewUsageEvent = typeof usageEvents.$inferInsert;
export type Balance = typeof balances.$inferSelect;
export type Budget = typeof budgets.$inferSelect;
export type NewBudget = typeof budgets.$inferInsert;
export type AlertRule = typeof alertRules.$inferSelect;
export type NewAlertRule = typeof alertRules.$inferInsert;
export type AlertDelivery = typeof alertDeliveries.$inferSelect;
export type OrgIngestSecret = typeof orgIngestSecrets.$inferSelect;

export * from "./auth-schema";
