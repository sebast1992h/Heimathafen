CREATE TABLE `expeditions` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`family_id` integer NOT NULL,
	`title` text NOT NULL,
	`emoji` text,
	`color_key` text DEFAULT 'sky' NOT NULL,
	`note` text,
	`due_on` text,
	`active` integer DEFAULT true NOT NULL,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
ALTER TABLE `chores` ADD `expedition_id` integer;