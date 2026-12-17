CREATE TABLE `chore_completions` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`chore_id` integer NOT NULL,
	`date` text NOT NULL,
	`done_by` integer,
	`points_user_id` integer,
	`points` integer DEFAULT 0 NOT NULL,
	`status` text NOT NULL,
	`approved_by` integer,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `completion_unique` ON `chore_completions` (`chore_id`,`date`);--> statement-breakpoint
CREATE TABLE `chores` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`family_id` integer NOT NULL,
	`title` text NOT NULL,
	`emoji` text,
	`assignee_id` integer,
	`days` text DEFAULT '' NOT NULL,
	`time_of_day` text DEFAULT 'day' NOT NULL,
	`points` integer DEFAULT 1 NOT NULL,
	`needs_approval` integer DEFAULT true NOT NULL,
	`active` integer DEFAULT true NOT NULL,
	`starts_on` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `events` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`family_id` integer NOT NULL,
	`title` text NOT NULL,
	`emoji` text,
	`person_id` integer,
	`date` text NOT NULL,
	`end_date` text,
	`start_time` text,
	`end_time` text,
	`all_day` integer DEFAULT false NOT NULL,
	`repeat` text DEFAULT 'none' NOT NULL,
	`location` text,
	`created_by` integer
);
--> statement-breakpoint
CREATE TABLE `families` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`name` text NOT NULL,
	`timezone` text DEFAULT 'Europe/Berlin' NOT NULL,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `point_ledger` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`user_id` integer NOT NULL,
	`delta` integer NOT NULL,
	`reason` text NOT NULL,
	`ref_type` text,
	`ref_id` integer,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `redemptions` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`reward_id` integer NOT NULL,
	`user_id` integer NOT NULL,
	`cost` integer NOT NULL,
	`status` text DEFAULT 'requested' NOT NULL,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `rewards` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`family_id` integer NOT NULL,
	`title` text NOT NULL,
	`emoji` text,
	`cost` integer NOT NULL,
	`active` integer DEFAULT true NOT NULL
);
--> statement-breakpoint
CREATE TABLE `sessions` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` integer NOT NULL,
	`is_display` integer DEFAULT false NOT NULL,
	`expires_at` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `users` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`family_id` integer NOT NULL,
	`name` text NOT NULL,
	`role` text DEFAULT 'child' NOT NULL,
	`color_key` text DEFAULT 'teal' NOT NULL,
	`emoji` text,
	`email` text,
	`password_hash` text,
	`pin_hash` text,
	`active` integer DEFAULT true NOT NULL,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `users_email_unique` ON `users` (`email`);