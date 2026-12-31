CREATE TABLE `care_moments` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`family_id` integer NOT NULL,
	`by_id` integer NOT NULL,
	`for_id` integer NOT NULL,
	`text` text NOT NULL,
	`day` text NOT NULL,
	`thanked_by` text DEFAULT '' NOT NULL,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `care_moments_family` ON `care_moments` (`family_id`,`day`);--> statement-breakpoint
CREATE TABLE `care_reviews` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`family_id` integer NOT NULL,
	`month` text NOT NULL,
	`user_id` integer NOT NULL,
	`seen` text DEFAULT '' NOT NULL,
	`much` text DEFAULT '' NOT NULL,
	`area_ids` text DEFAULT '' NOT NULL,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `care_review_unique` ON `care_reviews` (`user_id`,`month`);