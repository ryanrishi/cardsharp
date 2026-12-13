import { relations, sql } from "drizzle-orm";
import { index, integer, real, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";

export const programs = sqliteTable("programs", {
  id: integer().primaryKey({ autoIncrement: true }),
  name: text().notNull().unique(),
});

export const redemptions = sqliteTable(
  "redemptions",
  {
    id: integer().primaryKey({ autoIncrement: true }),
    programId: integer()
      .notNull()
      .references(() => programs.id, { onDelete: "cascade" }),
    name: text().notNull(),
    lowCentsPerPoint: real().notNull(),
    highCentsPerPoint: real().notNull(),
    isDefault: integer({ mode: "boolean" }).notNull().default(false),
  },
  (t) => [uniqueIndex("redemptions_one_default").on(t.programId).where(sql`${t.isDefault} = 1`)],
);

export const cards = sqliteTable("cards", {
  id: integer().primaryKey({ autoIncrement: true }),
  name: text().notNull().unique(),
  issuer: text().notNull(),
  programId: integer()
    .notNull()
    .references(() => programs.id),
  annualFeeCents: integer().notNull(),
  baseMultiplier: real().notNull(),
  anniversaryMonth: integer(),
  active: integer({ mode: "boolean" }).notNull().default(true),
  sourceUrl: text(),
  verifiedOn: text(),
});

export const categories = sqliteTable("categories", {
  id: text().primaryKey(),
  label: text().notNull(),
});

export const earnRules = sqliteTable(
  "earn_rules",
  {
    id: integer().primaryKey({ autoIncrement: true }),
    cardId: integer()
      .notNull()
      .references(() => cards.id, { onDelete: "cascade" }),
    categoryId: text()
      .notNull()
      .references(() => categories.id),
    multiplier: real().notNull(),
    annualCapCents: integer(),
    multiplierAfterCap: real(),
    notes: text(),
    sourceUrl: text(),
    verifiedOn: text(),
  },
  (t) => [uniqueIndex("earn_rules_card_category").on(t.cardId, t.categoryId)],
);

export const creditPeriods = ["monthly", "semiannual", "annual", "cardmember_year"] as const;
export const creditDetections = ["statement_credit", "merchant_spend", "manual"] as const;

export const credits = sqliteTable("credits", {
  id: integer().primaryKey({ autoIncrement: true }),
  cardId: integer()
    .notNull()
    .references(() => cards.id, { onDelete: "cascade" }),
  name: text().notNull(),
  amountCents: integer().notNull(),
  period: text({ enum: creditPeriods }).notNull(),
  detection: text({ enum: creditDetections }).notNull(),
  matchPattern: text(),
  endsOn: text(),
  notes: text(),
  sourceUrl: text(),
  verifiedOn: text(),
});

export const creditUsage = sqliteTable(
  "credit_usage",
  {
    id: integer().primaryKey({ autoIncrement: true }),
    creditId: integer()
      .notNull()
      .references(() => credits.id, { onDelete: "cascade" }),
    periodStart: text().notNull(),
    amountCents: integer().notNull(),
  },
  (t) => [uniqueIndex("credit_usage_credit_period").on(t.creditId, t.periodStart)],
);

export const trackerIssuers = ["amex", "chase"] as const;

export const issuerTrackers = sqliteTable(
  "issuer_trackers",
  {
    id: integer().primaryKey({ autoIncrement: true }),
    issuer: text({ enum: trackerIssuers }).notNull(),
    name: text().notNull(),
    usedCents: integer().notNull(),
    totalCents: integer().notNull(),
    periodEnd: text(),
    seenAt: text().notNull(),
    creditId: integer().references(() => credits.id, { onDelete: "set null" }),
  },
  (t) => [uniqueIndex("issuer_trackers_issuer_name").on(t.issuer, t.name)],
);

export const categoryMap = sqliteTable("category_map", {
  plaidDetailed: text().primaryKey(),
  categoryId: text()
    .notNull()
    .references(() => categories.id),
});

export const plaidItemStatuses = ["ok", "login_required", "error"] as const;

export const plaidItems = sqliteTable("plaid_items", {
  id: text().primaryKey(),
  institutionName: text().notNull(),
  accessTokenEnc: text().notNull(),
  cursor: text(),
  status: text({ enum: plaidItemStatuses }).notNull().default("ok"),
  lastError: text(),
  lastSyncedAt: text(),
});

export const plaidAccounts = sqliteTable("plaid_accounts", {
  id: text().primaryKey(),
  itemId: text()
    .notNull()
    .references(() => plaidItems.id, { onDelete: "cascade" }),
  name: text().notNull(),
  mask: text(),
  cardId: integer().references(() => cards.id, { onDelete: "set null" }),
});

export const transactions = sqliteTable(
  "transactions",
  {
    id: text().primaryKey(),
    accountId: text()
      .notNull()
      .references(() => plaidAccounts.id, { onDelete: "cascade" }),
    date: text().notNull(),
    amountCents: integer().notNull(),
    name: text().notNull(),
    merchantName: text(),
    plaidCategory: text(),
    overrideCategoryId: text().references(() => categories.id),
    pending: integer({ mode: "boolean" }).notNull(),
  },
  (t) => [index("transactions_date").on(t.date)],
);

export const merchantOverrides = sqliteTable("merchant_overrides", {
  merchantKey: text().primaryKey(),
  categoryId: text()
    .notNull()
    .references(() => categories.id),
});

export const transactionLabelKinds = ["credit", "offer", "ignore"] as const;

export const transactionLabels = sqliteTable("transaction_labels", {
  transactionId: text()
    .primaryKey()
    .references(() => transactions.id, { onDelete: "cascade" }),
  kind: text({ enum: transactionLabelKinds }).notNull(),
  creditId: integer().references(() => credits.id, { onDelete: "cascade" }),
});

export const programsRelations = relations(programs, ({ many }) => ({
  cards: many(cards),
  redemptions: many(redemptions),
}));

export const redemptionsRelations = relations(redemptions, ({ one }) => ({
  program: one(programs, { fields: [redemptions.programId], references: [programs.id] }),
}));

export const cardsRelations = relations(cards, ({ one, many }) => ({
  program: one(programs, { fields: [cards.programId], references: [programs.id] }),
  earnRules: many(earnRules),
  credits: many(credits),
  plaidAccounts: many(plaidAccounts),
}));

export const earnRulesRelations = relations(earnRules, ({ one }) => ({
  card: one(cards, { fields: [earnRules.cardId], references: [cards.id] }),
  category: one(categories, { fields: [earnRules.categoryId], references: [categories.id] }),
}));

export const creditsRelations = relations(credits, ({ one, many }) => ({
  card: one(cards, { fields: [credits.cardId], references: [cards.id] }),
  usage: many(creditUsage),
}));

export const issuerTrackersRelations = relations(issuerTrackers, ({ one }) => ({
  credit: one(credits, { fields: [issuerTrackers.creditId], references: [credits.id] }),
}));

export const creditUsageRelations = relations(creditUsage, ({ one }) => ({
  credit: one(credits, { fields: [creditUsage.creditId], references: [credits.id] }),
}));

export const plaidItemsRelations = relations(plaidItems, ({ many }) => ({
  accounts: many(plaidAccounts),
}));

export const plaidAccountsRelations = relations(plaidAccounts, ({ one, many }) => ({
  item: one(plaidItems, { fields: [plaidAccounts.itemId], references: [plaidItems.id] }),
  card: one(cards, { fields: [plaidAccounts.cardId], references: [cards.id] }),
  transactions: many(transactions),
}));

export const transactionsRelations = relations(transactions, ({ one }) => ({
  account: one(plaidAccounts, { fields: [transactions.accountId], references: [plaidAccounts.id] }),
}));
