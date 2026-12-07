CREATE TABLE `org_ingest_secrets` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`organization_id` text NOT NULL,
	`secret_hash` text NOT NULL,
	`secret_prefix` text NOT NULL,
	`created_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	`rotated_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	`last_used_at` integer,
	FOREIGN KEY (`organization_id`) REFERENCES `organization`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `org_ingest_secrets_org_uidx` ON `org_ingest_secrets` (`organization_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `org_ingest_secrets_hash_uidx` ON `org_ingest_secrets` (`secret_hash`);