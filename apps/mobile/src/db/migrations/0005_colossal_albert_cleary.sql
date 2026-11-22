CREATE TABLE `pattern_stop_dist` (
	`id` text PRIMARY KEY NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	`deleted_at` integer,
	`source` text NOT NULL,
	`official_key` text,
	`pattern_stop_id` text NOT NULL,
	`dist_m` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `pattern_stop_dist_official_key_unique` ON `pattern_stop_dist` (`official_key`);--> statement-breakpoint
CREATE UNIQUE INDEX `pattern_stop_dist_pattern_stop` ON `pattern_stop_dist` (`pattern_stop_id`);