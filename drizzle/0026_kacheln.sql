CREATE TABLE `item_symbols` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`family_id` integer NOT NULL,
	`name` text NOT NULL,
	`symbol` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `item_symbol_name` ON `item_symbols` (`family_id`,`name`);--> statement-breakpoint
ALTER TABLE `recipes` ADD `bought_json` text DEFAULT '[]' NOT NULL;