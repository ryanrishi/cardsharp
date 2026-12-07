import { asc, desc, eq, gte } from "drizzle-orm";
import type { Db } from "@/db";
import { categories, plaidAccounts, transactions } from "@/db/schema";
import { localToday } from "@/lib/dates";
import { isPurchase, merchantKey } from "./category";
import { matchesCredit } from "./credits";
import { rankCards } from "./earn";
import { loadCategorizer, loadCreditStatuses, loadRewardCards } from "./load";

export type LookupInput = { merchant: string; amountCents: number; category?: string };

const PAST_PURCHASES = 10;

export async function loadLookup(db: Db, { merchant, amountCents, category }: LookupInput) {
  const today = localToday();
  const [cards, allCategories, categorize, creditStatuses] = await Promise.all([
    loadRewardCards(db),
    db.select().from(categories).orderBy(asc(categories.label)).all(),
    loadCategorizer(db),
    loadCreditStatuses(db, today),
  ]);
  const cardNameByAccount = new Map(
    (await db.query.plaidAccounts.findMany({ with: { card: true } })).map((a) => [a.id, a.card?.name ?? null]),
  );

  const key = merchant ? merchantKey({ name: merchant, merchantName: null }) : "";
  const pastPurchases = key
    ? db
        .select()
        .from(transactions)
        .orderBy(desc(transactions.date))
        .all()
        .filter((t) => isPurchase(t) && (merchantKey(t) === key || merchantKey({ name: t.name, merchantName: null }) === key))
    : [];

  let categoryId = category && category !== "auto" ? category : undefined;
  let categorySource = "chosen";
  if (!categoryId && merchant) {
    const last = pastPurchases[0];
    categoryId = categorize({
      name: last?.name ?? merchant,
      merchantName: last?.merchantName ?? merchant,
      plaidCategory: last?.plaidCategory ?? null,
      overrideCategoryId: null,
    });
    categorySource = last ? "from your past purchases" : "unknown merchant; pick a category";
  }

  const yearSpend = new Map<string, number>();
  const rows = db
    .select({ t: transactions, cardId: plaidAccounts.cardId })
    .from(transactions)
    .innerJoin(plaidAccounts, eq(transactions.accountId, plaidAccounts.id))
    .where(gte(transactions.date, `${today.slice(0, 4)}-01-01`))
    .all();
  for (const { t, cardId } of rows) {
    if (cardId == null || !isPurchase(t)) continue;
    const k = `${cardId}|${categorize(t)}`;
    yearSpend.set(k, (yearSpend.get(k) ?? 0) + t.amountCents);
  }
  const capUsage = (cardId: number, c: string) => yearSpend.get(`${cardId}|${c}`) ?? 0;

  const activeCards = cards.filter((c) => c.active);
  const ranked = categoryId ? rankCards(activeCards, categoryId, amountCents, capUsage) : [];
  const applicableCredits = merchant
    ? creditStatuses.filter(
        (c) =>
          c.credit.detection === "merchant_spend" &&
          c.credit.matchPattern &&
          c.status.remainingCents > 0 &&
          matchesCredit(c.credit.matchPattern, { name: merchant, merchantName: null }),
      )
    : [];

  return {
    today,
    categoryId,
    categorySource,
    categoryLabel: allCategories.find((c) => c.id === categoryId)?.label,
    allCategories,
    activeCards,
    ranked,
    capUsage,
    applicableCredits,
    creditStatuses,
    pastPurchases: pastPurchases.slice(0, PAST_PURCHASES).map((t) => ({
      date: t.date,
      amountCents: t.amountCents,
      cardName: cardNameByAccount.get(t.accountId) ?? null,
      categoryId: categorize(t),
    })),
  };
}
