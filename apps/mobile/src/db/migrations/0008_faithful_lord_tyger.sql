ALTER TABLE `journey` ADD `trip_id` text;--> statement-breakpoint
ALTER TABLE `journey` ADD `service_date` text;--> statement-breakpoint
ALTER TABLE `journey` ADD `plan_json` text;--> statement-breakpoint
ALTER TABLE `journey` ADD `arrival_estimated` integer DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE `journey` ADD `closed_at` integer;