CREATE TABLE `transaction_labels` (
	`transaction_id` text PRIMARY KEY NOT NULL,
	`kind` text NOT NULL,
	`credit_id` integer,
	FOREIGN KEY (`transaction_id`) REFERENCES `transactions`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`credit_id`) REFERENCES `credits`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
UPDATE `credits` SET `detection` = 'statement_credit', `match_pattern` = 'travel credit'
WHERE `name` = 'Travel credit' AND `detection` = 'manual' AND `match_pattern` IS NULL
  AND `card_id` IN (SELECT `id` FROM `cards` WHERE `name` = 'Chase Sapphire Reserve');
--> statement-breakpoint
UPDATE `credits` SET `detection` = 'statement_credit', `match_pattern` = 'resy credit'
WHERE `name` = 'Resy credit' AND `detection` = 'manual' AND `match_pattern` IS NULL
  AND `card_id` IN (SELECT `id` FROM `cards` WHERE `name` = 'Amex Gold');
--> statement-breakpoint
UPDATE `credits` SET `detection` = 'statement_credit', `match_pattern` = 'dining credit',
  `notes` = CASE WHEN `notes` = 'Enrollment required' THEN 'Enrollment required; Grubhub, Seamless, Buffalo Wild Wings, Five Guys, The Cheesecake Factory, Wonder' ELSE `notes` END
WHERE `name` = 'Dining credit' AND `detection` = 'merchant_spend'
  AND `match_pattern` = 'grubhub|seamless|buffalo wild wings|five guys|cheesecake factory|\bwonder\b'
  AND `card_id` IN (SELECT `id` FROM `cards` WHERE `name` = 'Amex Gold');
--> statement-breakpoint
UPDATE `credits` SET `detection` = 'statement_credit'
WHERE `name` = 'Dunkin'' credit' AND `detection` = 'merchant_spend' AND `match_pattern` = 'dunkin'
  AND `card_id` IN (SELECT `id` FROM `cards` WHERE `name` = 'Amex Gold');
--> statement-breakpoint
INSERT INTO `credits` (`card_id`, `name`, `amount_cents`, `period`, `detection`, `match_pattern`, `notes`, `source_url`, `verified_on`)
SELECT `id`, 'Shops at Chase credit', 25000, 'annual', 'statement_credit', 'shops at chase', 'Unlocked by $75K spend in a calendar year', 'https://www.chase.com/sapphire-cards/personal/reserve', '2026-12-12'
FROM `cards` WHERE `name` = 'Chase Sapphire Reserve'
  AND NOT EXISTS (SELECT 1 FROM `credits` WHERE `credits`.`card_id` = `cards`.`id` AND `credits`.`name` = 'Shops at Chase credit');
