import type { Db } from "@/db";
import { loadLookup, type LookupInput } from "@/rewards/lookup";
import type { AskContext } from "./context";

export async function loadAskContext(db: Db, input: LookupInput): Promise<AskContext> {
  const [lookup, cards] = await Promise.all([
    loadLookup(db, input),
    db.query.cards.findMany({
      where: (c, { eq }) => eq(c.active, true),
      with: { earnRules: true, program: { with: { redemptions: true } } },
      orderBy: (c, { asc }) => asc(c.name),
    }),
  ]);

  return {
    today: lookup.today,
    merchant: input.merchant,
    amountCents: input.amountCents,
    category: lookup.categoryLabel ? { label: lookup.categoryLabel, source: lookup.categorySource } : null,
    categories: lookup.allCategories,
    cards: cards.map((card) => {
      const r = card.program.redemptions.find((x) => x.isDefault);
      return {
        name: card.name,
        program: card.program.name,
        annualFeeCents: card.annualFeeCents,
        baseMultiplier: card.baseMultiplier,
        redemption: r ? { name: r.name, low: r.lowCentsPerPoint, high: r.highCentsPerPoint } : null,
        rules: card.earnRules.map((rule) => ({ ...rule, spentThisYearCents: lookup.capUsage(card.id, rule.categoryId) })),
      };
    }),
    ranking: lookup.ranked.map((e) => ({
      cardName: e.card.name,
      points: e.points,
      valueCents: e.valueCents,
      lowValueCents: e.lowValueCents,
      highValueCents: e.highValueCents,
    })),
    credits: lookup.creditStatuses
      .filter((c) => c.status.remainingCents > 0)
      .map((c) => ({
        cardName: c.card.name,
        name: c.credit.name,
        amountCents: c.credit.amountCents,
        remainingCents: c.status.remainingCents,
        daysLeft: c.status.daysLeft,
        notes: c.credit.notes,
        merchantPattern: c.credit.matchPattern,
        appliesToThisMerchant: lookup.applicableCredits.some((a) => a.credit.id === c.credit.id),
      })),
    pastPurchases: lookup.pastPurchases,
  };
}
