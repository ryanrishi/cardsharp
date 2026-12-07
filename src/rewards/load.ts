import { and, asc, gte, lt } from "drizzle-orm";
import type { Db } from "@/db";
import { transactions } from "@/db/schema";
import { audit } from "./audit";
import { isPurchase, resolveCategory, type Categorizable } from "./category";
import { creditStatus, periodFor } from "./credits";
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

export async function loadCreditStatuses(db: Db, today: string) {
  const yearAgo = `${Number(today.slice(0, 4)) - 1}${today.slice(4)}`;
  const cards = await db.query.cards.findMany({
    where: (c, { eq }) => eq(c.active, true),
    with: {
      credits: { with: { usage: true } },
      plaidAccounts: {
        with: { transactions: { where: (t, { gte }) => gte(t.date, yearAgo) } },
      },
    },
    orderBy: (c, { asc }) => asc(c.name),
  });

  return cards.flatMap((card) => {
    const purchases = card.plaidAccounts.flatMap((a) => a.transactions);
    return card.credits
      .filter((credit) => credit.endsOn == null || credit.endsOn >= today)
      .map((credit) => {
        const { start } = periodFor(credit.period, today, card.anniversaryMonth);
        const manualCents = credit.usage.find((u) => u.periodStart === start)?.amountCents ?? 0;
        return {
          card,
          credit,
          manualCents,
          needsAnniversaryMonth: credit.period === "cardmember_year" && card.anniversaryMonth == null,
          status: creditStatus(credit, today, card.anniversaryMonth, purchases, manualCents),
        };
      });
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
