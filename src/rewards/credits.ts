export type CreditPeriod = "monthly" | "semiannual" | "annual" | "cardmember_year";

export type CreditDefinition = {
  id: number;
  amountCents: number;
  period: CreditPeriod;
  detection: "merchant_spend" | "manual";
  matchPattern: string | null;
  endsOn: string | null;
};

export type Purchase = {
  id: string;
  date: string;
  amountCents: number;
  name: string;
  merchantName: string | null;
  pending: boolean;
};

export type CreditStatus = {
  start: string;
  end: string;
  /** Days until the period resets or the benefit ends, whichever is first. */
  daysLeft: number;
  usedCents: number;
  remainingCents: number;
  matches: Purchase[];
};

const iso = (y: number, m: number) => new Date(Date.UTC(y, m - 1, 1)).toISOString().slice(0, 10);

/** The period that contains `date`, as [start, end) ISO dates. A cardmember year without an anniversary month is treated as a calendar year. */
export function periodFor(period: CreditPeriod, date: string, anniversaryMonth: number | null): { start: string; end: string } {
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

export function matchesCredit(pattern: string, p: Pick<Purchase, "name" | "merchantName">): boolean {
  const re = new RegExp(pattern, "i");
  return re.test(p.name) || (p.merchantName != null && re.test(p.merchantName));
}

const DAY_MS = 86_400_000;

/** `purchases` are the purchases on the credit's card; pending ones do not count until they post. `manualCents` is what the owner marked as used for this period. */
export function creditStatus(
  credit: CreditDefinition,
  today: string,
  anniversaryMonth: number | null,
  purchases: Purchase[],
  manualCents: number,
): CreditStatus {
  const { start, end } = periodFor(credit.period, today, anniversaryMonth);
  const matches =
    credit.detection === "merchant_spend" && credit.matchPattern
      ? purchases.filter((p) => !p.pending && p.date >= start && p.date < end && p.amountCents > 0 && matchesCredit(credit.matchPattern!, p))
      : [];
  const detected = matches.reduce((sum, p) => sum + p.amountCents, 0);
  const usedCents = Math.min(credit.amountCents, detected + manualCents);
  return {
    start,
    end,
    daysLeft: Math.round((Math.min(Date.parse(end), credit.endsOn ? Date.parse(credit.endsOn) + DAY_MS : Infinity) - Date.parse(today)) / DAY_MS),
    usedCents,
    remainingCents: credit.amountCents - usedCents,
    matches,
  };
}
