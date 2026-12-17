ALTER TABLE `chores` ADD `once_date` text;--> statement-breakpoint
ALTER TABLE `events` ADD `person_ids` text DEFAULT '' NOT NULL;
--> statement-breakpoint
UPDATE `events` SET `person_ids` = CAST(`person_id` AS TEXT) WHERE `person_id` IS NOT NULL;
