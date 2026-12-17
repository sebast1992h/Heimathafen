ALTER TABLE `calendar_sources` ADD `kind` text DEFAULT 'regular' NOT NULL;--> statement-breakpoint
ALTER TABLE `ext_events` ADD `event_type` text;