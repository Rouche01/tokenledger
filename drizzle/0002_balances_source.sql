PRAGMA foreign_keys=OFF;--> statement-breakpoint
CREATE TABLE `__new_alert_rules` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`kind` text NOT NULL,
	`channel` text DEFAULT 'telegram' NOT NULL,
	`target` text NOT NULL,
	`budget_id` integer,
	`config_json` text DEFAULT '{}' NOT NULL,
	`enabled` integer DEFAULT true NOT NULL,
	`created_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	`updated_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	FOREIGN KEY (`budget_id`) REFERENCES `budgets`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
INSERT INTO `__new_alert_rules`("id", "kind", "channel", "target", "budget_id", "config_json", "enabled", "created_at", "updated_at") SELECT "id", "kind", "channel", "target", "budget_id", "config_json", "enabled", "created_at", "updated_at" FROM `alert_rules`;--> statement-breakpoint
DROP TABLE `alert_rules`;--> statement-breakpoint
ALTER TABLE `__new_alert_rules` RENAME TO `alert_rules`;--> statement-breakpoint
PRAGMA foreign_keys=ON;--> statement-breakpoint
ALTER TABLE `balances` ADD `source` text DEFAULT 'api' NOT NULL;