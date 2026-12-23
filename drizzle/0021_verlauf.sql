CREATE TABLE `audit_activity` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`token` text NOT NULL,
	`family_id` integer NOT NULL,
	`at` integer NOT NULL,
	`user_id` integer,
	`source` text NOT NULL,
	`action` text NOT NULL,
	`detail` text DEFAULT '' NOT NULL,
	`blocked` text,
	`undo_of` integer,
	`undone_at` integer,
	`undone_by` integer
);
--> statement-breakpoint
CREATE UNIQUE INDEX `audit_activity_token_unique` ON `audit_activity` (`token`);--> statement-breakpoint
CREATE INDEX `audit_activity_family` ON `audit_activity` (`family_id`,`at`);--> statement-breakpoint
CREATE TABLE `audit_change` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`token` text NOT NULL,
	`tbl` text NOT NULL,
	`row_key` text NOT NULL,
	`op` text NOT NULL,
	`before` text,
	`after` text
);
--> statement-breakpoint
CREATE INDEX `audit_change_token` ON `audit_change` (`token`);--> statement-breakpoint
CREATE INDEX `audit_change_row` ON `audit_change` (`tbl`,`row_key`);