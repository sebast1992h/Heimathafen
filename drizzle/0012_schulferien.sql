CREATE TABLE `school_holidays` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`state` text NOT NULL,
	`name` text NOT NULL,
	`start_date` text NOT NULL,
	`end_date` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `school_holidays_uq` ON `school_holidays` (`state`,`name`,`start_date`);--> statement-breakpoint
ALTER TABLE `events` ADD `no_school` integer DEFAULT false NOT NULL;