ALTER TABLE `event_rules` ADD `only_persons` text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE `event_rules` ADD `partial` integer DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE `event_rules` ADD `no_school` integer DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE `event_rules` ADD `remind_min` integer;--> statement-breakpoint
ALTER TABLE `event_rules` ADD `remind_who` text DEFAULT 'event' NOT NULL;--> statement-breakpoint
ALTER TABLE `event_rules` ADD `tasks` text DEFAULT '[]' NOT NULL;