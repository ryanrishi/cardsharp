import type { TrackerIssuer } from "./snapshot";

export type MatchCandidate = { id: number; name: string; amountCents: number; cardIssuer: string };

const issuerPattern: Record<TrackerIssuer, RegExp> = {
  amex: /amex|american express/i,
  chase: /chase/i,
};

const STOP_WORDS = new Set(["the", "credit", "credits", "benefit", "statement", "card", "and", "with", "your"]);

function tokens(name: string): Set<string> {
  return new Set(
    name
      .toLowerCase()
      .replace(/\$[\d,.]+/g, " ")
      .replace(/[^a-z0-9]+/g, " ")
      .split(" ")
      .filter((w) => w.length > 1 && !STOP_WORDS.has(w) && !/^\d+$/.test(w)),
  );
}

export function issuerMatches(issuer: TrackerIssuer, cardIssuer: string): boolean {
  return issuerPattern[issuer].test(cardIssuer);
}

/** Picks the issuer's card credit whose name shares the most words with the tracker name; a same amount breaks ties. */
export function matchCredit(issuer: TrackerIssuer, tracker: { name: string; totalCents: number }, candidates: MatchCandidate[]): number | null {
  const wanted = tokens(tracker.name);
  let best: { id: number; score: number } | null = null;
  for (const c of candidates) {
    if (!issuerMatches(issuer, c.cardIssuer)) continue;
    const shared = [...tokens(c.name)].filter((w) => wanted.has(w)).length;
    if (shared === 0) continue;
    const score = shared * 2 + Number(c.amountCents === tracker.totalCents);
    if (!best || score > best.score) best = { id: c.id, score };
  }
  return best?.id ?? null;
}
