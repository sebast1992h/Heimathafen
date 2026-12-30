UPDATE `event_rules` SET `tasks` = json_array(json_object('id', 0, 'title', `pack_title`, 'after', json('false'), 'days', `pack_days_before`, 'time', `pack_time`, 'assigneeId', `pack_assignee_id`, 'points', `pack_points`, 'approval', json(CASE WHEN `pack_approval` THEN 'true' ELSE 'false' END))) WHERE coalesce(`pack_title`, '') <> '';--> statement-breakpoint
ALTER TABLE `event_rules` DROP COLUMN `pack_title`;--> statement-breakpoint
ALTER TABLE `event_rules` DROP COLUMN `pack_days_before`;--> statement-breakpoint
ALTER TABLE `event_rules` DROP COLUMN `pack_time`;--> statement-breakpoint
ALTER TABLE `event_rules` DROP COLUMN `pack_assignee_id`;--> statement-breakpoint
ALTER TABLE `event_rules` DROP COLUMN `pack_points`;--> statement-breakpoint
ALTER TABLE `event_rules` DROP COLUMN `pack_approval`;