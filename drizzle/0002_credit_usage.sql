CREATE TABLE `credit_usage` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`credit_id` integer NOT NULL,
	`period_start` text NOT NULL,
	`amount_cents` integer NOT NULL,
	FOREIGN KEY (`credit_id`) REFERENCES `credits`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `credit_usage_credit_period` ON `credit_usage` (`credit_id`,`period_start`);