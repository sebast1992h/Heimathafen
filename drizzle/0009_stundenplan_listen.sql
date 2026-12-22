CREATE TABLE `timetable` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`family_id` integer NOT NULL,
	`person_id` integer NOT NULL,
	`weekday` integer NOT NULL,
	`start_time` text NOT NULL,
	`end_time` text NOT NULL,
	`subject` text NOT NULL,
	`emoji` text,
	`room` text,
	`note` text
);
--> statement-breakpoint
ALTER TABLE `list_items` ADD `sort_order` integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `lists` ADD `sort_mode` text DEFAULT 'new' NOT NULL;--> statement-breakpoint
ALTER TABLE `lists` ADD `hidden` integer DEFAULT false NOT NULL;