CREATE TABLE `issuer_trackers` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`issuer` text NOT NULL,
	`name` text NOT NULL,
	`used_cents` integer NOT NULL,
	`total_cents` integer NOT NULL,
	`period_end` text,
	`seen_at` text NOT NULL,
	`credit_id` integer,
	FOREIGN KEY (`credit_id`) REFERENCES `credits`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE UNIQUE INDEX `issuer_trackers_issuer_name` ON `issuer_trackers` (`issuer`,`name`);