CREATE TABLE `alert_deliveries` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`rule_id` integer NOT NULL,
	`fingerprint` text NOT NULL,
	`payload_json` text DEFAULT '{}' NOT NULL,
	`delivered_at` integer NOT NULL,
	`status` text DEFAULT 'sent' NOT NULL,
	`error` text,
	FOREIGN KEY (`rule_id`) REFERENCES `alert_rules`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `alert_deliveries_fingerprint_uidx` ON `alert_deliveries` (`fingerprint`);--> statement-breakpoint
CREATE INDEX `alert_deliveries_rule_delivered_idx` ON `alert_deliveries` (`rule_id`,`delivered_at`);--> statement-breakpoint
CREATE TABLE `alert_rules` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`kind` text NOT NULL,
	`channel` text DEFAULT 'discord' NOT NULL,
	`target` text NOT NULL,
	`budget_id` integer,
	`config_json` text DEFAULT '{}' NOT NULL,
	`enabled` integer DEFAULT true NOT NULL,
	`created_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	`updated_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	FOREIGN KEY (`budget_id`) REFERENCES `budgets`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `balances` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`provider_id` integer NOT NULL,
	`balance_usd` real,
	`balance_raw` real,
	`currency` text DEFAULT 'USD' NOT NULL,
	`observed_at` integer NOT NULL,
	`created_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	FOREIGN KEY (`provider_id`) REFERENCES `providers`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `balances_provider_observed_idx` ON `balances` (`provider_id`,`observed_at`);--> statement-breakpoint
CREATE TABLE `budgets` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`name` text NOT NULL,
	`scope` text DEFAULT 'global' NOT NULL,
	`scope_value` text,
	`amount_usd` real NOT NULL,
	`period` text DEFAULT 'monthly' NOT NULL,
	`thresholds_json` text DEFAULT '[50,80,100]' NOT NULL,
	`enabled` integer DEFAULT true NOT NULL,
	`created_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	`updated_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL
);
--> statement-breakpoint
CREATE INDEX `budgets_scope_idx` ON `budgets` (`scope`,`scope_value`);--> statement-breakpoint
CREATE TABLE `providers` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`slug` text NOT NULL,
	`display_name` text NOT NULL,
	`encrypted_api_key` text,
	`key_label` text DEFAULT '' NOT NULL,
	`default_tags_json` text DEFAULT '{}' NOT NULL,
	`last_sync_at` integer,
	`last_sync_error` text,
	`created_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	`updated_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `providers_slug_key_label_uidx` ON `providers` (`slug`,`key_label`);--> statement-breakpoint
CREATE TABLE `usage_events` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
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
	FOREIGN KEY (`provider_id`) REFERENCES `providers`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE UNIQUE INDEX `usage_events_provider_external_uidx` ON `usage_events` (`provider`,`external_id`);--> statement-breakpoint
CREATE INDEX `usage_events_occurred_at_idx` ON `usage_events` (`occurred_at`);--> statement-breakpoint
CREATE INDEX `usage_events_provider_occurred_idx` ON `usage_events` (`provider`,`occurred_at`);--> statement-breakpoint
CREATE INDEX `usage_events_tag_project_idx` ON `usage_events` (`tag_project`);--> statement-breakpoint
CREATE INDEX `usage_events_tag_source_idx` ON `usage_events` (`tag_source`);--> statement-breakpoint
CREATE INDEX `usage_events_tag_feature_idx` ON `usage_events` (`tag_feature`);