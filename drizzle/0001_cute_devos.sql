CREATE TABLE `calendar_sources` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`account_id` integer NOT NULL,
	`google_calendar_id` text NOT NULL,
	`name` text NOT NULL,
	`color` text,
	`enabled` integer DEFAULT false NOT NULL,
	`mode` text DEFAULT 'family' NOT NULL,
	`owner_user_id` integer,
	`last_synced_at` integer,
	`last_error` text
);
--> statement-breakpoint
CREATE UNIQUE INDEX `source_unique` ON `calendar_sources` (`account_id`,`google_calendar_id`);--> statement-breakpoint
CREATE TABLE `ext_events` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`source_id` integer NOT NULL,
	`google_id` text NOT NULL,
	`raw_title` text NOT NULL,
	`date` text NOT NULL,
	`end_date` text,
	`start_time` text,
	`end_time` text,
	`all_day` integer DEFAULT false NOT NULL,
	`location` text
);
--> statement-breakpoint
CREATE INDEX `ext_events_date` ON `ext_events` (`date`);--> statement-breakpoint
CREATE INDEX `ext_events_source` ON `ext_events` (`source_id`);--> statement-breakpoint
CREATE TABLE `google_accounts` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`family_id` integer NOT NULL,
	`owner_user_id` integer NOT NULL,
	`email` text NOT NULL,
	`refresh_token_enc` text NOT NULL,
	`status` text DEFAULT 'ok' NOT NULL,
	`last_error` text,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `google_account_email` ON `google_accounts` (`family_id`,`email`);--> statement-breakpoint
CREATE TABLE `settings` (
	`key` text PRIMARY KEY NOT NULL,
	`value` text NOT NULL
);
--> statement-breakpoint
ALTER TABLE `users` ADD `aliases` text;