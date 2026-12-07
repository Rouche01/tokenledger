INSERT OR IGNORE INTO `organization` (`id`, `name`, `slug`) VALUES ('org_personal_default', 'Personal', 'personal');--> statement-breakpoint
CREATE TEMP TABLE `_mig_providers` AS SELECT * FROM `providers`;--> statement-breakpoint
CREATE TEMP TABLE `_mig_usage_events` AS SELECT * FROM `usage_events`;--> statement-breakpoint
CREATE TEMP TABLE `_mig_balances` AS SELECT * FROM `balances`;--> statement-breakpoint
CREATE TEMP TABLE `_mig_budgets` AS SELECT * FROM `budgets`;--> statement-breakpoint
CREATE TEMP TABLE `_mig_alert_rules` AS SELECT * FROM `alert_rules`;--> statement-breakpoint
CREATE TEMP TABLE `_mig_alert_deliveries` AS SELECT * FROM `alert_deliveries`;--> statement-breakpoint
DROP TABLE `alert_deliveries`;--> statement-breakpoint
DROP TABLE `alert_rules`;--> statement-breakpoint
DROP TABLE `budgets`;--> statement-breakpoint
DROP TABLE `balances`;--> statement-breakpoint
DROP TABLE `usage_events`;--> statement-breakpoint
DROP TABLE `providers`;--> statement-breakpoint
CREATE TABLE `providers` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`organization_id` text NOT NULL,
	`slug` text NOT NULL,
	`display_name` text NOT NULL,
	`encrypted_api_key` text,
	`key_label` text DEFAULT '' NOT NULL,
	`default_tags_json` text DEFAULT '{}' NOT NULL,
	`last_sync_at` integer,
	`last_sync_error` text,
	`last_sync_meta_json` text,
	`created_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	`updated_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	FOREIGN KEY (`organization_id`) REFERENCES `organization`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
INSERT INTO `providers`("id", "organization_id", "slug", "display_name", "encrypted_api_key", "key_label", "default_tags_json", "last_sync_at", "last_sync_error", "last_sync_meta_json", "created_at", "updated_at") SELECT "id", (SELECT "id" FROM `organization` WHERE "slug" = 'personal' LIMIT 1), "slug", "display_name", "encrypted_api_key", "key_label", "default_tags_json", "last_sync_at", "last_sync_error", "last_sync_meta_json", "created_at", "updated_at" FROM `_mig_providers`;--> statement-breakpoint
CREATE UNIQUE INDEX `providers_org_slug_key_label_uidx` ON `providers` (`organization_id`,`slug`,`key_label`);--> statement-breakpoint
CREATE INDEX `providers_organization_id_idx` ON `providers` (`organization_id`);--> statement-breakpoint
CREATE TABLE `usage_events` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`organization_id` text NOT NULL,
	`provider_id` integer,
	`provider` text NOT NULL,
	`model` text,
	`cost_usd` real DEFAULT 0 NOT NULL,
	`occurred_at` integer NOT NULL,
	`input_tokens` integer,
	`output_tokens` integer,
	`unit_type` text DEFAULT 'tokens' NOT NULL,
	`units` real,
	`external_id` text,
	`tags_json` text DEFAULT '{}' NOT NULL,
	`tag_source` text,
	`tag_project` text,
	`tag_agent` text,
	`tag_feature` text,
	`tag_team` text,
	`tag_customer` text,
	`created_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	FOREIGN KEY (`organization_id`) REFERENCES `organization`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`provider_id`) REFERENCES `providers`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
INSERT INTO `usage_events`("id", "organization_id", "provider_id", "provider", "model", "cost_usd", "occurred_at", "input_tokens", "output_tokens", "unit_type", "units", "external_id", "tags_json", "tag_source", "tag_project", "tag_agent", "tag_feature", "tag_team", "tag_customer", "created_at") SELECT "id", (SELECT "id" FROM `organization` WHERE "slug" = 'personal' LIMIT 1), "provider_id", "provider", "model", "cost_usd", "occurred_at", "input_tokens", "output_tokens", "unit_type", "units", "external_id", "tags_json", "tag_source", "tag_project", "tag_agent", "tag_feature", "tag_team", "tag_customer", "created_at" FROM `_mig_usage_events`;--> statement-breakpoint
CREATE UNIQUE INDEX `usage_events_org_provider_external_uidx` ON `usage_events` (`organization_id`,`provider`,`external_id`);--> statement-breakpoint
CREATE INDEX `usage_events_org_occurred_idx` ON `usage_events` (`organization_id`,`occurred_at`);--> statement-breakpoint
CREATE INDEX `usage_events_org_provider_occurred_idx` ON `usage_events` (`organization_id`,`provider`,`occurred_at`);--> statement-breakpoint
CREATE INDEX `usage_events_org_tag_project_idx` ON `usage_events` (`organization_id`,`tag_project`);--> statement-breakpoint
CREATE INDEX `usage_events_org_tag_source_idx` ON `usage_events` (`organization_id`,`tag_source`);--> statement-breakpoint
CREATE INDEX `usage_events_org_tag_feature_idx` ON `usage_events` (`organization_id`,`tag_feature`);--> statement-breakpoint
CREATE TABLE `balances` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`organization_id` text NOT NULL,
	`provider_id` integer NOT NULL,
	`balance_usd` real,
	`balance_raw` real,
	`currency` text DEFAULT 'USD' NOT NULL,
	`source` text DEFAULT 'api' NOT NULL,
	`observed_at` integer NOT NULL,
	`created_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	FOREIGN KEY (`organization_id`) REFERENCES `organization`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`provider_id`) REFERENCES `providers`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
INSERT INTO `balances`("id", "organization_id", "provider_id", "balance_usd", "balance_raw", "currency", "source", "observed_at", "created_at") SELECT "id", (SELECT "id" FROM `organization` WHERE "slug" = 'personal' LIMIT 1), "provider_id", "balance_usd", "balance_raw", "currency", "source", "observed_at", "created_at" FROM `_mig_balances`;--> statement-breakpoint
CREATE INDEX `balances_org_provider_observed_idx` ON `balances` (`organization_id`,`provider_id`,`observed_at`);--> statement-breakpoint
CREATE TABLE `budgets` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`organization_id` text NOT NULL,
	`name` text NOT NULL,
	`scope` text DEFAULT 'global' NOT NULL,
	`scope_value` text,
	`amount_usd` real NOT NULL,
	`period` text DEFAULT 'monthly' NOT NULL,
	`thresholds_json` text DEFAULT '[50,80,100]' NOT NULL,
	`enabled` integer DEFAULT true NOT NULL,
	`created_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	`updated_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	FOREIGN KEY (`organization_id`) REFERENCES `organization`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
INSERT INTO `budgets`("id", "organization_id", "name", "scope", "scope_value", "amount_usd", "period", "thresholds_json", "enabled", "created_at", "updated_at") SELECT "id", (SELECT "id" FROM `organization` WHERE "slug" = 'personal' LIMIT 1), "name", "scope", "scope_value", "amount_usd", "period", "thresholds_json", "enabled", "created_at", "updated_at" FROM `_mig_budgets`;--> statement-breakpoint
CREATE INDEX `budgets_org_scope_idx` ON `budgets` (`organization_id`,`scope`,`scope_value`);--> statement-breakpoint
CREATE TABLE `alert_rules` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`organization_id` text NOT NULL,
	`kind` text NOT NULL,
	`channel` text DEFAULT 'telegram' NOT NULL,
	`target` text NOT NULL,
	`budget_id` integer,
	`config_json` text DEFAULT '{}' NOT NULL,
	`enabled` integer DEFAULT true NOT NULL,
	`created_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	`updated_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	FOREIGN KEY (`organization_id`) REFERENCES `organization`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`budget_id`) REFERENCES `budgets`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
INSERT INTO `alert_rules`("id", "organization_id", "kind", "channel", "target", "budget_id", "config_json", "enabled", "created_at", "updated_at") SELECT "id", (SELECT "id" FROM `organization` WHERE "slug" = 'personal' LIMIT 1), "kind", "channel", "target", "budget_id", "config_json", "enabled", "created_at", "updated_at" FROM `_mig_alert_rules`;--> statement-breakpoint
CREATE INDEX `alert_rules_organization_id_idx` ON `alert_rules` (`organization_id`);--> statement-breakpoint
CREATE TABLE `alert_deliveries` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`organization_id` text NOT NULL,
	`rule_id` integer NOT NULL,
	`fingerprint` text NOT NULL,
	`payload_json` text DEFAULT '{}' NOT NULL,
	`delivered_at` integer NOT NULL,
	`status` text DEFAULT 'sent' NOT NULL,
	`error` text,
	FOREIGN KEY (`organization_id`) REFERENCES `organization`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`rule_id`) REFERENCES `alert_rules`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
INSERT INTO `alert_deliveries`("id", "organization_id", "rule_id", "fingerprint", "payload_json", "delivered_at", "status", "error") SELECT "id", (SELECT "id" FROM `organization` WHERE "slug" = 'personal' LIMIT 1), "rule_id", "fingerprint", "payload_json", "delivered_at", "status", "error" FROM `_mig_alert_deliveries`;--> statement-breakpoint
CREATE UNIQUE INDEX `alert_deliveries_org_fingerprint_uidx` ON `alert_deliveries` (`organization_id`,`fingerprint`);--> statement-breakpoint
CREATE INDEX `alert_deliveries_rule_delivered_idx` ON `alert_deliveries` (`rule_id`,`delivered_at`);--> statement-breakpoint
DROP TABLE `_mig_alert_deliveries`;--> statement-breakpoint
DROP TABLE `_mig_alert_rules`;--> statement-breakpoint
DROP TABLE `_mig_budgets`;--> statement-breakpoint
DROP TABLE `_mig_balances`;--> statement-breakpoint
DROP TABLE `_mig_usage_events`;--> statement-breakpoint
DROP TABLE `_mig_providers`;