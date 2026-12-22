CREATE TABLE `pack_checks` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`person_id` integer NOT NULL,
	`date` text NOT NULL,
	`item` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `pack_checks_uq` ON `pack_checks` (`person_id`,`date`,`item`);--> statement-breakpoint
ALTER TABLE `timetable` ADD `bring` text;