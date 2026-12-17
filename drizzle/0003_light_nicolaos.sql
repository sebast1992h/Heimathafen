CREATE TABLE `bring_accounts` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`family_id` integer NOT NULL,
	`email` text NOT NULL,
	`password_enc` text NOT NULL,
	`user_uuid` text NOT NULL,
	`name` text,
	`lists_json` text DEFAULT '[]' NOT NULL,
	`status` text DEFAULT 'ok' NOT NULL,
	`last_error` text,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `bring_accounts_family_id_unique` ON `bring_accounts` (`family_id`);--> statement-breakpoint
CREATE TABLE `bring_links` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`list_id` integer NOT NULL,
	`account_id` integer NOT NULL,
	`bring_list_uuid` text NOT NULL,
	`bring_list_name` text NOT NULL,
	`last_synced_at` integer,
	`last_error` text
);
--> statement-breakpoint
CREATE UNIQUE INDEX `bring_links_list_id_unique` ON `bring_links` (`list_id`);--> statement-breakpoint
CREATE TABLE `list_items` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`list_id` integer NOT NULL,
	`text` text NOT NULL,
	`spec` text DEFAULT '' NOT NULL,
	`checked` integer DEFAULT false NOT NULL,
	`deleted` integer DEFAULT false NOT NULL,
	`bring_uuid` text,
	`bring_state` text,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `list_items_list` ON `list_items` (`list_id`);--> statement-breakpoint
CREATE TABLE `lists` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`family_id` integer NOT NULL,
	`title` text NOT NULL,
	`emoji` text,
	`active` integer DEFAULT true NOT NULL,
	`created_at` integer NOT NULL
);
