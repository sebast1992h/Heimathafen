CREATE TABLE `trip_bags` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`family_id` integer NOT NULL,
	`name` text NOT NULL,
	`emoji` text,
	`user_id` integer
);
--> statement-breakpoint
CREATE TABLE `trip_categories` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`family_id` integer NOT NULL,
	`name` text NOT NULL,
	`emoji` text,
	`sort_order` integer DEFAULT 0 NOT NULL,
	`source_key` text
);
--> statement-breakpoint
CREATE TABLE `trip_gear` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`family_id` integer NOT NULL,
	`name` text NOT NULL,
	`category_id` integer,
	`scope` text DEFAULT 'each' NOT NULL,
	`groups` text DEFAULT '' NOT NULL,
	`user_ids` text DEFAULT '' NOT NULL,
	`species` text DEFAULT '' NOT NULL,
	`amount` real DEFAULT 1 NOT NULL,
	`per_day` integer DEFAULT false NOT NULL,
	`max_qty` integer,
	`phase` text DEFAULT 'pack' NOT NULL,
	`overnight` integer DEFAULT false NOT NULL,
	`always` integer DEFAULT false NOT NULL,
	`weather` text,
	`source_key` text,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `trip_gear_family` ON `trip_gear` (`family_id`);--> statement-breakpoint
CREATE TABLE `trip_gear_types` (
	`gear_id` integer NOT NULL,
	`type_id` integer NOT NULL,
	PRIMARY KEY(`gear_id`, `type_id`)
);
--> statement-breakpoint
CREATE TABLE `trip_items` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`trip_id` integer NOT NULL,
	`gear_id` integer,
	`name` text NOT NULL,
	`category_id` integer,
	`qty` integer DEFAULT 1 NOT NULL,
	`phase` text DEFAULT 'pack' NOT NULL,
	`user_id` integer,
	`pet_id` integer,
	`bag_id` integer,
	`checked_at` integer,
	`checked_by` integer,
	`list_item_id` integer,
	`origin` text DEFAULT 'template' NOT NULL,
	`edited` integer DEFAULT false NOT NULL,
	`dismissed` integer DEFAULT false NOT NULL,
	`by_child` integer DEFAULT false NOT NULL,
	`unused` integer DEFAULT false NOT NULL,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `trip_items_trip` ON `trip_items` (`trip_id`);--> statement-breakpoint
CREATE TABLE `trip_travelers` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`trip_id` integer NOT NULL,
	`user_id` integer,
	`pet_id` integer
);
--> statement-breakpoint
CREATE INDEX `trip_travelers_trip` ON `trip_travelers` (`trip_id`);--> statement-breakpoint
CREATE TABLE `trip_types` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`family_id` integer NOT NULL,
	`name` text NOT NULL,
	`emoji` text,
	`sort_order` integer DEFAULT 0 NOT NULL,
	`source_key` text
);
--> statement-breakpoint
CREATE TABLE `trips` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`family_id` integer NOT NULL,
	`title` text NOT NULL,
	`emoji` text,
	`color_key` text DEFAULT 'sky' NOT NULL,
	`from_date` text NOT NULL,
	`to_date` text NOT NULL,
	`place_name` text,
	`lat` real,
	`lon` real,
	`type_ids` text DEFAULT '' NOT NULL,
	`bag_ids` text DEFAULT '' NOT NULL,
	`event_id` integer,
	`google_source_id` integer,
	`google_event_id` text,
	`weather_off` text DEFAULT '' NOT NULL,
	`reviewed_at` integer,
	`archived_at` integer,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
ALTER TABLE `chores` ADD `trip_id` integer;--> statement-breakpoint
ALTER TABLE `users` ADD `birthday` text;