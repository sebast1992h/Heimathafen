CREATE TABLE `note_reads` (
	`note_id` integer NOT NULL,
	`user_id` integer NOT NULL,
	PRIMARY KEY(`note_id`, `user_id`)
);
--> statement-breakpoint
CREATE TABLE `notes` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`family_id` integer NOT NULL,
	`from_id` integer NOT NULL,
	`to_id` integer,
	`text` text NOT NULL,
	`created_at` integer NOT NULL
);
