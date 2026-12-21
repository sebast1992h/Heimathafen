ALTER TABLE `users` ADD `in_school` integer DEFAULT false NOT NULL;--> statement-breakpoint
UPDATE `users` SET `in_school` = 1 WHERE `id` IN (SELECT `person_id` FROM `timetable`);
