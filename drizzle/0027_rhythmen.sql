ALTER TABLE `chores` ADD `repeat_unit` text DEFAULT 'week' NOT NULL;--> statement-breakpoint
ALTER TABLE `chores` ADD `repeat_every` integer DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE `chores` ADD `month_rule` text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE `chores` ADD `repeat_since` text;