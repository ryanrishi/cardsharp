import { dollars } from "@/lib/format";

export type AskContext = {
  today: string;
  merchant: string;
  amountCents: number;
  category: { label: string; source: string } | null;
  categories: { id: string; label: string }[];
  cards: {
    name: string;
    program: string;
    annualFeeCents: number;
    baseMultiplier: number;
    redemption: { name: string; low: number; high: number } | null;
    rules: { categoryId: string; multiplier: number; annualCapCents: number | null; multiplierAfterCap: number | null; notes: string | null; spentThisYearCents: number }[];
  }[];
  ranking: { cardName: string; points: number; valueCents: number; lowValueCents: number; highValueCents: number }[];
  credits: {
    cardName: string;
    name: string;
    amountCents: number;
    remainingCents: number;
    daysLeft: number;
    notes: string | null;
    merchantPattern: string | null;
    appliesToThisMerchant: boolean;
  }[];
  pastPurchases: { date: string; amountCents: number; cardName: string | null; categoryId: string }[];
};

export const SYSTEM_PROMPT = `You help one person pick which credit card to use for a purchase, to get the most value.
Use only the data given. Value = points × cents per point (the default redemption range; use the midpoint unless the question says otherwise).
Consider, in order: an unused card credit that this purchase would use (a credit is worth its full dollar value, more than points), the category multiplier and any annual cap left, and portal or booking-channel bonuses the data mentions.
If the merchant's category is uncertain, say which category you assumed and how the answer changes if it is different.
Answer with the card to use first, then a short reason with the numbers. Keep it under 120 words. Plain text, no markdown tables.`;

export function formatAskContext(c: AskContext): string {
  const label = (id: string) => c.categories.find((x) => x.id === id)?.label ?? id;
  const lines: string[] = [
    `Today: ${c.today}`,
    `Purchase: ${c.merchant || "(no merchant given)"}, ${dollars(c.amountCents)}`,
    `Category: ${c.category ? `${c.category.label} (${c.category.source})` : "not known"}`,
    "",
    "Cards:",
  ];

  for (const card of c.cards) {
    const r = card.redemption;
    lines.push(
      `- ${card.name} (${card.program}; annual fee ${dollars(card.annualFeeCents)}; points valued ${r ? `${r.low}–${r.high}¢ via ${r.name}` : "1¢"}; ${card.baseMultiplier}x on everything else)`,
    );
    for (const rule of card.rules) {
      const cap =
        rule.annualCapCents != null
          ? `; cap ${dollars(rule.annualCapCents)}/yr, ${dollars(rule.spentThisYearCents)} used this year, then ${rule.multiplierAfterCap ?? card.baseMultiplier}x`
          : rule.spentThisYearCents > 0
            ? `; ${dollars(rule.spentThisYearCents)} spent this year`
            : "";
      lines.push(`  - ${rule.multiplier}x ${label(rule.categoryId)}${cap}${rule.notes ? ` (${rule.notes})` : ""}`);
    }
  }

  if (c.ranking.length > 0) {
    lines.push("", "Computed value for this purchase (best first):");
    for (const r of c.ranking) {
      lines.push(`- ${r.cardName}: ${Math.round(r.points)} points ≈ ${dollars(r.valueCents)} (${dollars(r.lowValueCents)}–${dollars(r.highValueCents)})`);
    }
  }

  lines.push("", "Unused credits this period:");
  if (c.credits.length === 0) lines.push("- none");
  for (const cr of c.credits) {
    const scope = cr.appliesToThisMerchant
      ? "; APPLIES to this merchant"
      : cr.merchantPattern
        ? `; only at merchants matching /${cr.merchantPattern}/i${c.merchant ? ", not this one" : ""}`
        : "; merchant eligibility not tracked, see notes";
    lines.push(
      `- ${cr.cardName}: ${cr.name}, ${dollars(cr.remainingCents)} of ${dollars(cr.amountCents)} left, ${cr.daysLeft} days left${scope}${cr.notes ? ` (${cr.notes})` : ""}`,
    );
  }

  if (c.pastPurchases.length > 0) {
    lines.push("", `Past purchases at this merchant (newest first):`);
    for (const p of c.pastPurchases) {
      lines.push(`- ${p.date}: ${dollars(p.amountCents)} on ${p.cardName ?? "an unmapped account"}, categorized ${label(p.categoryId)}`);
    }
  }

  return lines.join("\n");
}
