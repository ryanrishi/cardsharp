import { periodsBetween, usageIn, type CardTransaction, type CreditDefinition, type Period } from "./credits";

/** `usedOn` is the date of the last transaction counted in the period, or the period start when only a check-off counts. */
export type PeriodUsage = Period & { usedCents: number; amountCents: number; usedOn: string };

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
    .map((p) => {
      const { usedCents, matches } = usageIn(credit, p, transactions, manualCents.get(p.start) ?? 0);
      const usedOn = matches.reduce((latest, t) => (t.date > latest ? t.date : latest), p.start);
      return { ...p, amountCents: credit.amountCents, usedCents, usedOn };
    });
}

export type CardYear = Period & { capturedCents: number };

/** Credit value captured per cardmember year. A credit period counts in the cardmember year of its `usedOn` date. */
export function cardYears(anniversaryMonth: number | null, from: string, today: string, histories: PeriodUsage[][]): CardYear[] {
  const usages = histories.flat();
  return periodsBetween("cardmember_year", from, today, anniversaryMonth).map((year) => ({
    ...year,
    capturedCents: usages.filter((u) => u.usedOn >= year.start && u.usedOn < year.end).reduce((sum, u) => sum + u.usedCents, 0),
  }));
}
