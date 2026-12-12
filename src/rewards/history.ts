import { periodsBetween, usageIn, type CardTransaction, type CreditDefinition, type Period } from "./credits";

export type PeriodUsage = Period & { usedCents: number; amountCents: number };

/** Periods from the one that contains `from` to the current one, up to the credit's end date. `manualCents` maps a period start to the owner's check-off. */
export function creditHistory(
  credit: CreditDefinition,
  from: string,
  today: string,
  anniversaryMonth: number | null,
  transactions: CardTransaction[],
  manualCents: ReadonlyMap<string, number>,
): PeriodUsage[] {
  return periodsBetween(credit.period, from, today, anniversaryMonth)
    .filter((p) => credit.endsOn == null || p.start <= credit.endsOn)
    .map((p) => ({ ...p, amountCents: credit.amountCents, usedCents: usageIn(credit, p, transactions, manualCents.get(p.start) ?? 0).usedCents }));
}

export type CardYear = Period & { capturedCents: number };

/** Credit value captured per cardmember year. A credit period counts in the cardmember year it starts in. */
export function cardYears(anniversaryMonth: number | null, from: string, today: string, histories: PeriodUsage[][]): CardYear[] {
  const usages = histories.flat();
  return periodsBetween("cardmember_year", from, today, anniversaryMonth).map((year) => ({
    ...year,
    capturedCents: usages.filter((u) => u.start >= year.start && u.start < year.end).reduce((sum, u) => sum + u.usedCents, 0),
  }));
}
