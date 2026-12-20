ALTER TABLE `chores` ADD `estimate_minutes` integer;--> statement-breakpoint
ALTER TABLE `chores` ADD `backlog` integer DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE `chores` ADD `candidate_ids` text DEFAULT '' NOT NULL;