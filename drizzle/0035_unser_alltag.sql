CREATE TABLE `care_areas` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`family_id` integer NOT NULL,
	`key` text,
	`title` text NOT NULL,
	`emoji` text,
	`sort_order` integer DEFAULT 0 NOT NULL,
	`think_who` text DEFAULT '' NOT NULL,
	`think_min` integer DEFAULT 0 NOT NULL,
	`do_who` text DEFAULT '' NOT NULL,
	`do_min` integer DEFAULT 0 NOT NULL,
	`agreed_at` integer
);
--> statement-breakpoint
CREATE INDEX `care_areas_family` ON `care_areas` (`family_id`,`sort_order`);--> statement-breakpoint
CREATE TABLE `care_people` (
	`user_id` integer PRIMARY KEY NOT NULL,
	`family_id` integer NOT NULL,
	`work_min` integer,
	`ready_at` integer
);
--> statement-breakpoint
CREATE TABLE `care_views` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`area_id` integer NOT NULL,
	`user_id` integer NOT NULL,
	`think_who` text DEFAULT '' NOT NULL,
	`think_min` integer DEFAULT 0 NOT NULL,
	`do_who` text DEFAULT '' NOT NULL,
	`do_min` integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `care_view_unique` ON `care_views` (`area_id`,`user_id`);