ALTER TABLE `chores` ADD `overdue_since` text;
--> statement-breakpoint
INSERT OR IGNORE INTO `settings` (`key`, `value`) VALUES ('carry_since', date('now', 'localtime'));
