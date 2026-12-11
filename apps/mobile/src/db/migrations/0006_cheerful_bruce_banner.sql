CREATE TABLE `journey` (
	`id` text PRIMARY KEY NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	`deleted_at` integer,
	`source` text NOT NULL,
	`state` text NOT NULL,
	`outcome` text,
	`pattern_id` text,
	`board_pattern_stop_id` text,
	`alight_pattern_stop_id` text,
	`planned_alight_pattern_stop_id` text,
	`destination_name` text,
	`destination_lat` real,
	`destination_lon` real,
	`entered_at` integer NOT NULL,
	`left_origin_at` integer,
	`stop_arrived_at` integer,
	`boarded_at` integer,
	`board_provisional` integer DEFAULT false NOT NULL,
	`alighted_at` integer,
	`arrived_at` integer,
	`ride_id` text,
	`prev_json` text
);
--> statement-breakpoint
CREATE TABLE `journey_event` (
	`id` text PRIMARY KEY NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	`deleted_at` integer,
	`source` text NOT NULL,
	`journey_id` text NOT NULL,
	`at` integer NOT NULL,
	`type` text NOT NULL,
	`payload_json` text
);
--> statement-breakpoint
CREATE TABLE `shadow_guess` (
	`id` text PRIMARY KEY NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	`deleted_at` integer,
	`source` text NOT NULL,
	`transition` text NOT NULL,
	`at` integer NOT NULL,
	`pattern_stop_id` text,
	`would_be_state` text NOT NULL,
	`evidence_json` text,
	`answer` text,
	`answered_at` integer,
	`journey_id` text
);
--> statement-breakpoint
CREATE TABLE `stop_visit` (
	`id` text PRIMARY KEY NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	`deleted_at` integer,
	`source` text NOT NULL,
	`stop_id` text NOT NULL,
	`pattern_stop_id` text,
	`arrived_at` integer NOT NULL,
	`left_at` integer,
	`outcome` text NOT NULL,
	`origin` text DEFAULT 'tap' NOT NULL,
	`journey_id` text
);
--> statement-breakpoint
ALTER TABLE `observation` ADD `origin` text DEFAULT 'tap' NOT NULL;--> statement-breakpoint
ALTER TABLE `observation` ADD `uncertainty_s` integer;