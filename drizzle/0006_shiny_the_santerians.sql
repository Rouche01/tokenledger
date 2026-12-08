ALTER TABLE `usage_events` ADD `outcome` text DEFAULT 'ok' NOT NULL;--> statement-breakpoint
ALTER TABLE `usage_events` ADD `error_code` text;--> statement-breakpoint
ALTER TABLE `usage_events` ADD `http_status` integer;--> statement-breakpoint
CREATE INDEX `usage_events_org_outcome_occurred_idx` ON `usage_events` (`organization_id`,`outcome`,`occurred_at`);