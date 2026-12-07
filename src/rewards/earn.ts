export type EarnRule = {
  categoryId: string;
  multiplier: number;
  annualCapCents: number | null;
  multiplierAfterCap: number | null;
};

export type CentsPerPoint = { low: number; high: number };

export type RewardCard = {
  id: number;
  name: string;
  active: boolean;
  baseMultiplier: number;
  centsPerPoint: CentsPerPoint;
  rules: EarnRule[];
};

export type Earning = {
  card: RewardCard;
  points: number;
  valueCents: number;
  lowValueCents: number;
  highValueCents: number;
};

function value(card: RewardCard, points: number): Earning {
  const { low, high } = card.centsPerPoint;
  return {
    card,
    points,
    valueCents: (points * (low + high)) / 2,
    lowValueCents: points * low,
    highValueCents: points * high,
  };
}

export type CapUsage = (cardId: number, categoryId: string) => number;

const noCapUsage: CapUsage = () => 0;

export function earn(
  card: RewardCard,
  categoryId: string,
  amountCents: number,
  capUsedCents = 0,
): Earning {
  if (amountCents <= 0) return value(card, 0);

  const rule = card.rules.find((r) => r.categoryId === categoryId);
  const bonus = rule?.multiplier ?? card.baseMultiplier;

  let points: number;
  if (rule?.annualCapCents == null) {
    points = (amountCents / 100) * bonus;
  } else {
    const capLeftCents = Math.max(rule.annualCapCents - capUsedCents, 0);
    const atBonusCents = Math.min(amountCents, capLeftCents);
    const afterCap = rule.multiplierAfterCap ?? card.baseMultiplier;
    points = (atBonusCents / 100) * bonus + ((amountCents - atBonusCents) / 100) * afterCap;
  }

  return value(card, points);
}

export function rankCards(
  cards: RewardCard[],
  categoryId: string,
  amountCents: number,
  capUsage: CapUsage = noCapUsage,
): Earning[] {
  return cards
    .map((card) => earn(card, categoryId, amountCents, capUsage(card.id, categoryId)))
    .sort((a, b) => b.valueCents - a.valueCents);
}

export function missedValueCents(
  cards: RewardCard[],
  usedCardId: number,
  categoryId: string,
  amountCents: number,
  capUsage: CapUsage = noCapUsage,
): number {
  const ranked = rankCards(cards, categoryId, amountCents, capUsage);
  const used = ranked.find((e) => e.card.id === usedCardId);
  if (!used) return 0;
  return ranked[0].valueCents - used.valueCents;
}
