import { earn, rankCards, type Earning, type RewardCard } from "./earn";

export type AuditInput = {
  id: string;
  date: string;
  amountCents: number;
  cardId: number;
  categoryId: string;
};

export type AuditRow = AuditInput & {
  used: Earning;
  best: Earning;
  missedCents: number;
};

/** Transactions must be sorted by date, oldest first, so that annual caps fill in order. */
export function audit(transactions: AuditInput[], cards: RewardCard[]): AuditRow[] {
  const cardsById = new Map(cards.map((c) => [c.id, c]));
  const candidates = cards.filter((c) => c.active);
  const capSpend = new Map<string, number>();
  const capKey = (cardId: number, categoryId: string, date: string) => `${date.slice(0, 4)}|${cardId}|${categoryId}`;
  const capUsed = (date: string) => (cardId: number, categoryId: string) =>
    capSpend.get(capKey(cardId, categoryId, date)) ?? 0;

  const rows: AuditRow[] = [];
  for (const t of transactions) {
    const card = cardsById.get(t.cardId);
    if (!card) continue;

    const used = earn(card, t.categoryId, t.amountCents, capUsed(t.date)(card.id, t.categoryId));
    const [top] = rankCards(candidates, t.categoryId, t.amountCents, capUsed(t.date));
    const best = top && top.valueCents > used.valueCents ? top : used;
    rows.push({ ...t, used, best, missedCents: best.valueCents - used.valueCents });

    if (t.amountCents > 0) {
      const key = capKey(card.id, t.categoryId, t.date);
      capSpend.set(key, (capSpend.get(key) ?? 0) + t.amountCents);
    }
  }
  return rows;
}
