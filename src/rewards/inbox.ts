import { countsToward, type CardTransaction, type CreditDefinition } from "./credits";

const REFUND_WINDOW_DAYS = 180;
const DAY_MS = 86_400_000;
const processorPrefix = /^(sp|sq|tst|aplpay|dd|pp|paypal)(\s*\*\s*|\s+)/;

/** Short keys that let "SP MARINE LAYER" and "Marine Layer" match, from both the raw name and Plaid's merchant name. */
export function merchantStems(t: Pick<CardTransaction, "name" | "merchantName">): string[] {
  return [t.merchantName, t.name].flatMap((s) => {
    const stem = s?.toLowerCase().replace(processorPrefix, "").replace(/[^a-z]/g, "").slice(0, 6);
    return stem ? [stem] : [];
  });
}

export const isChaseOffer = (t: Pick<CardTransaction, "name">) => /^offer:/i.test(t.name);

const isPayment = (t: Pick<CardTransaction, "plaidCategory">) => t.plaidCategory?.startsWith("LOAN_PAYMENTS_") ?? false;

/**
 * A negative transaction looks like a refund when a purchase of at least that amount was made at the same merchant on the same card in the
 * 180 days before it. A whole-dollar amount that equals no such purchase is more likely a merchant offer, such as an Amex Offer.
 */
export function looksLikeRefund(t: CardTransaction, cardTransactions: CardTransaction[]): boolean {
  const amount = -t.amountCents;
  const stems = merchantStems(t);
  const purchases = cardTransactions.filter(
    (p) =>
      p.amountCents >= amount &&
      p.date <= t.date &&
      Date.parse(t.date) - Date.parse(p.date) <= REFUND_WINDOW_DAYS * DAY_MS &&
      merchantStems(p).some((s) => stems.includes(s)),
  );
  if (purchases.length === 0) return false;
  return amount % 100 !== 0 || purchases.some((p) => p.amountCents === amount);
}

/** Posted negative transactions on one card that are not payments, Chase Offers, known credits, labeled, or likely refunds. */
export function inbox(cardTransactions: CardTransaction[], cardCredits: CreditDefinition[]): CardTransaction[] {
  return cardTransactions.filter(
    (t) =>
      t.amountCents < 0 &&
      !t.pending &&
      t.label == null &&
      !isPayment(t) &&
      !isChaseOffer(t) &&
      !cardCredits.some((c) => countsToward(c, t)) &&
      !looksLikeRefund(t, cardTransactions),
  );
}

export type OfferYear = { year: string; savedCents: number; count: number };

/** Chase Offers (posted as "Offer:<merchant>") and transactions the owner labeled as offer savings, per calendar year, newest first. */
export function offersByYear(cardTransactions: CardTransaction[]): OfferYear[] {
  const years = new Map<string, OfferYear>();
  for (const t of cardTransactions) {
    if (t.pending || t.amountCents >= 0) continue;
    if (t.label ? t.label.kind !== "offer" : !isChaseOffer(t)) continue;
    const year = t.date.slice(0, 4);
    const y = years.get(year) ?? { year, savedCents: 0, count: 0 };
    y.savedCents -= t.amountCents;
    y.count += 1;
    years.set(year, y);
  }
  return [...years.values()].sort((a, b) => b.year.localeCompare(a.year));
}
