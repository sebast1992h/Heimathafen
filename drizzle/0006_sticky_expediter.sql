CREATE TABLE `item_categories` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`family_id` integer NOT NULL,
	`name` text NOT NULL,
	`category` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `item_category_name` ON `item_categories` (`family_id`,`name`);--> statement-breakpoint
ALTER TABLE `calendar_sources` ADD `access_role` text;--> statement-breakpoint
ALTER TABLE `google_accounts` ADD `scope` text;--> statement-breakpoint
ALTER TABLE `list_items` ADD `bring_spec` text;--> statement-breakpoint
ALTER TABLE `list_items` ADD `category` text;--> statement-breakpoint
ALTER TABLE `lists` ADD `grouped` integer DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE `users` ADD `photo_name` text;