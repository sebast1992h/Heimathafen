CREATE TABLE `chore_skips` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`chore_id` integer NOT NULL,
	`date` text NOT NULL,
	`skipped_by` integer,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `chore_skip_unique` ON `chore_skips` (`chore_id`,`date`);