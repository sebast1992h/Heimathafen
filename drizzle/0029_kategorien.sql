CREATE TABLE `chore_categories` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`family_id` integer NOT NULL,
	`name` text NOT NULL,
	`emoji` text,
	`sort_order` integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
ALTER TABLE `chores` ADD `category_id` integer;
--> statement-breakpoint
INSERT INTO `chore_categories` (`family_id`, `name`, `emoji`, `sort_order`) SELECT `id`, 'Haushalt', '🏠', 1 FROM `families`;
--> statement-breakpoint
INSERT INTO `chore_categories` (`family_id`, `name`, `emoji`, `sort_order`) SELECT `id`, 'Schule', '🎒', 2 FROM `families`;
--> statement-breakpoint
INSERT INTO `chore_categories` (`family_id`, `name`, `emoji`, `sort_order`) SELECT `id`, 'Tiere', '🐾', 3 FROM `families`;
--> statement-breakpoint
INSERT OR IGNORE INTO `settings` (`key`, `value`) VALUES ('open_since', date('now', 'localtime'));
