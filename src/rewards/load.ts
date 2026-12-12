import { and, asc, gte, lt } from "drizzle-orm";
import type { Db } from "@/db";
import { transactions } from "@/db/schema";
import { audit } from "./audit";
import { isPurchase, resolveCategory, type Categorizable } from "./category";
import { creditStatus, periodFor, type CardTransaction } from "./credits";
import { cardYears, creditHistory } from "./history";
import { inbox, offersByYear } from "./inbox";
import type { RewardCard } from "./earn";

export async function loadRewardCards(db: Db): Promise<RewardCard[]> {
  const cards = await db.query.cards.findMany({
    with: { earnRules: true, program: { with: { redemptions: true } } },
  });
  return cards.map((c) => {
    const redemption = c.program.redemptions.find((r) => r.isDefault);
    return {
      id: c.id,
      name: c.name,
      active: c.active,
      baseMultiplier: c.baseMultiplier,
      centsPerPoint: redemption
        ? { low: redemption.lowCentsPerPoint, high: redemption.highCentsPerPoint }
        : { low: 1, high: 1 },
      rules: c.earnRules,
    };
  });
}

async function loadCardTransactions(db: Db) {
  const [cards, labels] = await Promise.all([
    db.query.cards.findMany({
      where: (c, { eq }) => eq(c.active, true),
      with: { credits: { with: { usage: true } }, plaidAccounts: { with: { transactions: true } } },
      orderBy: (c, { asc }) => asc(c.name),
    }),
    db.query.transactionLabels.findMany(),
  ]);
  const labelById = new Map(labels.map((l) => [l.transactionId, { kind: l.kind, creditId: l.creditId }]));
  return cards.map(({ plaidAccounts, ...card }) => ({
    card,
    transactions: plaidAccounts
      .flatMap((a) => a.transactions)
      .map((t): CardTransaction => ({ ...t, label: labelById.get(t.id) ?? null }))
      .sort((a, b) => b.date.localeCompare(a.date)),
  }));
}

export async function loadCreditStatuses(db: Db, today: string) {
  return (await loadCardTransactions(db)).flatMap(({ card, transactions }) =>
    card.credits
      .filter((credit) => credit.endsOn == null || credit.endsOn >= today)
      .map((credit) => {
        const { start } = periodFor(credit.period, today, card.anniversaryMonth);
        const manualCents = credit.usage.find((u) => u.periodStart === start)?.amountCents ?? 0;
        return {
          card,
          credit,
          manualCents,
          needsAnniversaryMonth: credit.period === "cardmember_year" && card.anniversaryMonth == null,
          status: creditStatus(credit, today, card.anniversaryMonth, transactions, manualCents),
        };
      }),
  );
}

/** Per card, over the last 24 months: credit history, value captured per cardmember year (whole years), the inbox, and offer savings. */
export async function loadCreditOverview(db: Db, today: string) {
  const from = new Date(Date.UTC(Number(today.slice(0, 4)), Number(today.slice(5, 7)) - 24, 1)).toISOString().slice(0, 10);
  return (await loadCardTransactions(db)).map(({ card, transactions }) => {
    const yearsFrom = periodFor("cardmember_year", from, card.anniversaryMonth).start;
    const histories = card.credits.map((credit) => ({
      credit,
      history: creditHistory(credit, yearsFrom, today, card.anniversaryMonth, transactions, new Map(credit.usage.map((u) => [u.periodStart, u.amountCents]))),
    }));
    return {
      card,
      dataSince: transactions.at(-1)?.date ?? null,
      credits: histories
        .map(({ credit, history }) => ({ credit, history: history.filter((p) => p.end > from) }))
        .filter((c) => c.history.length > 0),
      years: cardYears(card.anniversaryMonth, yearsFrom, today, histories.map((c) => c.history)),
      inbox: inbox(transactions, card.credits).filter((t) => t.date >= from),
      labeled: transactions.filter((t) => t.label != null),
      offers: offersByYear(transactions),
    };
  });
}

export async function loadCategorizer(db: Db) {
  const [overrides, map] = await Promise.all([db.query.merchantOverrides.findMany(), db.query.categoryMap.findMany()]);
  const merchantOverrides = new Map(overrides.map((o) => [o.merchantKey, o.categoryId]));
  const categoryMap = new Map(map.map((c) => [c.plaidDetailed, c.categoryId]));
  return (t: Categorizable) => resolveCategory(t, merchantOverrides, categoryMap);
}

/** Audits purchases from January 1 of `from`'s year (so annual caps fill correctly) up to, not including, `to`. */
export async function loadAudit(db: Db, from: string, to: string) {
  const [cards, categorize, accounts, rows] = await Promise.all([
    loadRewardCards(db),
    loadCategorizer(db),
    db.query.plaidAccounts.findMany(),
    db
      .select()
      .from(transactions)
      .where(and(gte(transactions.date, `${from.slice(0, 4)}-01-01`), lt(transactions.date, to)))
      .orderBy(asc(transactions.date), asc(transactions.id))
      .all(),
  ]);

  const cardByAccount = new Map(accounts.map((a) => [a.id, a.cardId]));
  const audited = audit(
    rows.flatMap((t) => {
      const cardId = cardByAccount.get(t.accountId);
      return cardId == null || !isPurchase(t) ? [] : [{ id: t.id, date: t.date, amountCents: t.amountCents, cardId, categoryId: categorize(t) }];
    }),
    cards,
  );
  return { audited, transactionsById: new Map(rows.map((t) => [t.id, t])), accounts };
}
