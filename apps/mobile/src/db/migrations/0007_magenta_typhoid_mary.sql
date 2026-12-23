CREATE TABLE `pattern_shape` (
	`id` text PRIMARY KEY NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	`deleted_at` integer,
	`source` text NOT NULL,
	`official_key` text,
	`pattern_id` text NOT NULL,
	`points_json` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `pattern_shape_official_key_unique` ON `pattern_shape` (`official_key`);--> statement-breakpoint
CREATE UNIQUE INDEX `pattern_shape_pattern` ON `pattern_shape` (`pattern_id`);