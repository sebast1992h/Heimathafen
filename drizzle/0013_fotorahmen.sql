CREATE TABLE `frame_photos` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`family_id` integer NOT NULL,
	`image` text NOT NULL,
	`created_at` integer NOT NULL
);
