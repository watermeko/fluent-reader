CREATE TABLE `ai_records` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`item_id` integer NOT NULL,
	`kind` integer NOT NULL,
	`selection` text,
	`question` text,
	`content` text NOT NULL,
	`model` text NOT NULL,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `ai_records_item` ON `ai_records` (`item_id`,"created_at" desc,"id" desc);