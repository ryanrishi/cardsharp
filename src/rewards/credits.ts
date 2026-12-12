export type CreditPeriod = "monthly" | "semiannual" | "annual" | "cardmember_year";

export type CreditDefinition = {
  id: number;
  amountCents: number;
  period: CreditPeriod;
  detection: "statement_credit" | "merchant_spend" | "manual";
  matchPattern: string | null;
  endsOn: string | null;
};

export type TransactionLabel = { kind: "credit" | "offer" | "ignore"; creditId: number | null };

export type CardTransaction = {
  id: string;
  date: string;
  amountCents: number;
  name: string;
  merchantName: string | null;
  plaidCategory: string | null;
  pending: boolean;
  label: TransactionLabel | null;
};

export type Period = { start: string; end: string };

export type CreditStatus = Period & {
  /** Days until the period resets or the benefit ends, whichever is first. */
  daysLeft: number;
  usedCents: number;
  remainingCents: number;
  matches: CardTransaction[];
};

const iso = (y: number, m: number) => new Date(Date.UTC(y, m - 1, 1)).toISOString().slice(0, 10);

/** The period that contains `date`, as [start, end) ISO dates. A cardmember year without an anniversary month is treated as a calendar year. */
export function periodFor(period: CreditPeriod, date: string, anniversaryMonth: number | null): Period {
  const y = Number(date.slice(0, 4));
  const m = Number(date.slice(5, 7));
  switch (period) {
    case "monthly":
      return { start: iso(y, m), end: iso(y, m + 1) };
    case "semiannual": {
      const startMonth = m <= 6 ? 1 : 7;
      return { start: iso(y, startMonth), end: iso(y, startMonth + 6) };
    }
    case "annual":
      return { start: iso(y, 1), end: iso(y + 1, 1) };
    case "cardmember_year": {
      const am = anniversaryMonth ?? 1;
      const startYear = m >= am ? y : y - 1;
      return { start: iso(startYear, am), end: iso(startYear + 1, am) };
    }
  }
}

/** Every period from the one that contains `from` to the one that contains `to`, oldest first. */
export function periodsBetween(period: CreditPeriod, from: string, to: string, anniversaryMonth: number | null): Period[] {
  const periods: Period[] = [];
  for (let p = periodFor(period, from, anniversaryMonth); p.start <= to; p = periodFor(period, p.end, anniversaryMonth)) periods.push(p);
  return periods;
}

export const isChaseOffer = (t: Pick<CardTransaction, "name">) => /^offer:/i.test(t.name);

export function matchesCredit(pattern: string, t: Pick<CardTransaction, "name" | "merchantName">): boolean {
  const re = new RegExp(pattern, "i");
  return re.test(t.name) || (t.merchantName != null && re.test(t.merchantName));
}

/**
 * A posted transaction on the credit's card counts toward the credit when the owner labeled it with the credit or, if it has no label, when it
 * is dated on or before the credit's end date and matches the pattern: a statement credit (negative amount, not a Chase Offer) for
 * `statement_credit`, a purchase for `merchant_spend`.
 */
export function countsToward(credit: CreditDefinition, t: CardTransaction): boolean {
  if (t.pending) return false;
  if (t.label) return t.label.kind === "credit" && t.label.creditId === credit.id;
  if (!credit.matchPattern || (credit.endsOn != null && t.date > credit.endsOn)) return false;
  switch (credit.detection) {
    case "statement_credit":
      return t.amountCents < 0 && !isChaseOffer(t) && matchesCredit(credit.matchPattern, t);
    case "merchant_spend":
      return t.amountCents > 0 && matchesCredit(credit.matchPattern, t);
    case "manual":
      return false;
  }
}

/** `transactions` are those on the credit's card. `manualCents` is what the owner marked as used for this period. */
export function usageIn(credit: CreditDefinition, { start, end }: Period, transactions: CardTransaction[], manualCents: number) {
  const matches = transactions.filter((t) => t.date >= start && t.date < end && countsToward(credit, t));
  const detected = matches.reduce((sum, t) => sum + Math.abs(t.amountCents), 0);
  return { usedCents: Math.min(credit.amountCents, detected + manualCents), matches };
}

const DAY_MS = 86_400_000;

export function creditStatus(
  credit: CreditDefinition,
  today: string,
  anniversaryMonth: number | null,
  transactions: CardTransaction[],
  manualCents: number,
): CreditStatus {
  const period = periodFor(credit.period, today, anniversaryMonth);
  const { usedCents, matches } = usageIn(credit, period, transactions, manualCents);
  return {
    ...period,
    daysLeft: Math.round((Math.min(Date.parse(period.end), credit.endsOn ? Date.parse(credit.endsOn) + DAY_MS : Infinity) - Date.parse(today)) / DAY_MS),
    usedCents,
    remainingCents: credit.amountCents - usedCents,
    matches,
  };
}
