CREATE TABLE `absences` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`family_id` integer NOT NULL,
	`user_id` integer NOT NULL,
	`from_date` text NOT NULL,
	`to_date` text NOT NULL,
	`substitute_id` integer
);
--> statement-breakpoint
CREATE TABLE `pet_costs` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`pet_id` integer NOT NULL,
	`date` text NOT NULL,
	`cents` integer NOT NULL,
	`category` text DEFAULT 'Sonstiges' NOT NULL,
	`note` text
);
--> statement-breakpoint
CREATE TABLE `pet_docs` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`pet_id` integer NOT NULL,
	`title` text NOT NULL,
	`file` text NOT NULL,
	`mime` text NOT NULL,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `pet_health` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`pet_id` integer NOT NULL,
	`title` text NOT NULL,
	`last_on` text,
	`every_days` integer,
	`due_on` text
);
--> statement-breakpoint
CREATE TABLE `pet_logs` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`pet_id` integer NOT NULL,
	`kind` text NOT NULL,
	`user_id` integer,
	`day` text NOT NULL,
	`at` integer NOT NULL,
	`med_id` integer,
	`slot` text
);
--> statement-breakpoint
CREATE INDEX `pet_logs_pet_day` ON `pet_logs` (`pet_id`,`day`);--> statement-breakpoint
CREATE TABLE `pet_meds` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`pet_id` integer NOT NULL,
	`name` text NOT NULL,
	`dose` text,
	`times` text DEFAULT '08:00' NOT NULL,
	`starts_on` text NOT NULL,
	`ends_on` text,
	`stock` integer,
	`active` integer DEFAULT true NOT NULL
);
--> statement-breakpoint
CREATE TABLE `pet_weights` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`pet_id` integer NOT NULL,
	`date` text NOT NULL,
	`grams` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `pets` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`family_id` integer NOT NULL,
	`name` text NOT NULL,
	`species` text DEFAULT 'other' NOT NULL,
	`breed` text,
	`emoji` text,
	`color_key` text DEFAULT 'orange' NOT NULL,
	`photo_name` text,
	`birthday` text,
	`home_since` text,
	`chip` text,
	`insurance` text,
	`vet_name` text,
	`vet_phone` text,
	`vet_address` text,
	`food_item` text,
	`food_started_on` text,
	`food_days` integer,
	`notes` text,
	`sitter_note` text,
	`sitter_contact` text,
	`active` integer DEFAULT true NOT NULL,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
ALTER TABLE `chores` ADD `pet_id` integer;--> statement-breakpoint
ALTER TABLE `chores` ADD `pet_kind` text;--> statement-breakpoint
ALTER TABLE `chores` ADD `rotate_ids` text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE `events` ADD `pet_id` integer;