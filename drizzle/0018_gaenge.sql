DROP INDEX `meal_slot`;--> statement-breakpoint
ALTER TABLE `meal_plan` ADD `course` text DEFAULT 'Hauptgericht' NOT NULL;--> statement-breakpoint
CREATE INDEX `meal_day` ON `meal_plan` (`family_id`,`date`,`slot`);