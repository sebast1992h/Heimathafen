CREATE TABLE `meal_plan` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`family_id` integer NOT NULL,
	`date` text NOT NULL,
	`slot` text NOT NULL,
	`recipe_id` integer,
	`title` text NOT NULL,
	`emoji` text,
	`leftover` integer DEFAULT false NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `meal_slot` ON `meal_plan` (`family_id`,`date`,`slot`);--> statement-breakpoint
CREATE TABLE `recipes` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`family_id` integer NOT NULL,
	`source` text NOT NULL,
	`title` text NOT NULL,
	`emoji` text,
	`image_name` text,
	`source_url` text,
	`mealie_id` text,
	`mealie_slug` text,
	`ingredients_json` text DEFAULT '[]' NOT NULL,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `recipe_mealie` ON `recipes` (`family_id`,`mealie_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `recipe_url` ON `recipes` (`family_id`,`source_url`);