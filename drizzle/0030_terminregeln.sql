CREATE TABLE `event_rules` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`family_id` integer NOT NULL,
	`keywords` text NOT NULL,
	`emoji` text,
	`color_key` text,
	`hint` text,
	`person_id` integer,
	`pack_title` text,
	`pack_days_before` integer DEFAULT 1 NOT NULL,
	`pack_time` text DEFAULT 'evening' NOT NULL,
	`pack_assignee_id` integer,
	`pack_points` integer DEFAULT 0 NOT NULL,
	`pack_approval` integer DEFAULT false NOT NULL,
	`hide_event` integer DEFAULT false NOT NULL
);
--> statement-breakpoint
ALTER TABLE `chores` ADD `rule_key` text;