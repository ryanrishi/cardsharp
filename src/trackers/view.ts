import { localDate } from "@/lib/dates";

export type StoredTracker = { issuer: string; usedCents: number; totalCents: number; periodEnd: string | null; seenAt: string };

/** The issuer's number wins when it was read in the current period, on a later day than every transaction the app matched. */
export function preferIssuer(tracker: StoredTracker, today: string, periodStart: string, matchDates: string[]): boolean {
  const seenOn = localDate(new Date(tracker.seenAt));
  if (tracker.periodEnd != null && tracker.periodEnd < today) return false;
  return seenOn >= periodStart && matchDates.every((d) => seenOn > d);
}
