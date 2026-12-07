CREATE TABLE `merchant_overrides` (
	`merchant_key` text PRIMARY KEY NOT NULL,
	`category_id` text NOT NULL,
	FOREIGN KEY (`category_id`) REFERENCES `categories`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `plaid_accounts` (
	`id` text PRIMARY KEY NOT NULL,
	`item_id` text NOT NULL,
	`name` text NOT NULL,
	`mask` text,
	`card_id` integer,
	FOREIGN KEY (`item_id`) REFERENCES `plaid_items`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`card_id`) REFERENCES `cards`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE TABLE `plaid_items` (
	`id` text PRIMARY KEY NOT NULL,
	`institution_name` text NOT NULL,
	`access_token_enc` text NOT NULL,
	`cursor` text,
	`status` text DEFAULT 'ok' NOT NULL,
	`last_error` text,
	`last_synced_at` text
);
--> statement-breakpoint
CREATE TABLE `transactions` (
	`id` text PRIMARY KEY NOT NULL,
	`account_id` text NOT NULL,
	`date` text NOT NULL,
	`amount_cents` integer NOT NULL,
	`name` text NOT NULL,
	`merchant_name` text,
	`plaid_category` text,
	`override_category_id` text,
	`pending` integer NOT NULL,
	FOREIGN KEY (`account_id`) REFERENCES `plaid_accounts`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`override_category_id`) REFERENCES `categories`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `transactions_date` ON `transactions` (`date`);--> statement-breakpoint
DROP INDEX `cards_plaidAccountId_unique`;--> statement-breakpoint
ALTER TABLE `cards` DROP COLUMN `plaid_account_id`;