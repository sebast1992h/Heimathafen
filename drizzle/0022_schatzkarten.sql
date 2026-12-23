CREATE TABLE `card_members` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`card_id` integer NOT NULL,
	`user_id` integer NOT NULL,
	`chore_ids` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `card_pauses` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`card_id` integer NOT NULL,
	`from_date` text NOT NULL,
	`to_date` text
);
--> statement-breakpoint
CREATE TABLE `card_wins` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`card_id` integer NOT NULL,
	`user_id` integer NOT NULL,
	`won_on` text NOT NULL,
	`redemption_id` integer,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `card_win_unique` ON `card_wins` (`card_id`,`user_id`,`won_on`);--> statement-breakpoint
CREATE TABLE `treasure_cards` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`family_id` integer NOT NULL,
	`title` text NOT NULL,
	`emoji` text,
	`mode` text DEFAULT 'each' NOT NULL,
	`days` integer NOT NULL,
	`reward_id` integer,
	`bonus` integer DEFAULT 0 NOT NULL,
	`repeats` integer DEFAULT false NOT NULL,
	`starts_on` text NOT NULL,
	`active` integer DEFAULT true NOT NULL,
	`created_at` integer NOT NULL
);
