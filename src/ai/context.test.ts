import { describe, expect, it } from "vitest";
import { formatAskContext, type AskContext } from "./context";

const base: AskContext = {
  today: "2026-12-06",
  merchant: "Whole Foods",
  amountCents: 8_000,
  category: { label: "US supermarkets", source: "from your past purchases" },
  categories: [
    { id: "groceries", label: "US supermarkets" },
    { id: "dining", label: "Dining" },
  ],
  cards: [
    {
      name: "Amex Gold",
      program: "Amex Membership Rewards",
      annualFeeCents: 32_500,
      baseMultiplier: 1,
      redemption: { name: "Airline and hotel transfers", low: 1.3, high: 2 },
      rules: [
        { categoryId: "groceries", multiplier: 4, annualCapCents: 2_500_000, multiplierAfterCap: 1, notes: "US supermarkets", spentThisYearCents: 820_000 },
        { categoryId: "dining", multiplier: 4, annualCapCents: null, multiplierAfterCap: null, notes: null, spentThisYearCents: 0 },
      ],
    },
  ],
  ranking: [{ cardName: "Amex Gold", points: 320, valueCents: 528, lowValueCents: 416, highValueCents: 640 }],
  credits: [],
  pastPurchases: [{ date: "2026-11-30", amountCents: 6_512, cardName: "Amex Gold", categoryId: "groceries" }],
};

describe("formatAskContext", () => {
  it("includes the purchase, card rules with cap progress, ranking, credits, and history", () => {
    const text = formatAskContext(base);
    expect(text).toContain("Purchase: Whole Foods, $80.00");
    expect(text).toContain("Category: US supermarkets (from your past purchases)");
    expect(text).toContain("points valued 1.3–2¢ via Airline and hotel transfers");
    expect(text).toContain("4x US supermarkets; cap $25,000.00/yr, $8,200.00 used this year, then 1x (US supermarkets)");
    expect(text).toContain("  - 4x Dining\n");
    expect(text).toContain("- Amex Gold: 320 points ≈ $5.28 ($4.16–$6.40)");
    expect(text).toContain("Unused credits this period:\n- none");
    expect(text).toContain("- 2026-11-30: $65.12 on Amex Gold, categorized US supermarkets");
  });

  it("marks which credits apply to this merchant", () => {
    const credit = { cardName: "Amex Gold", amountCents: 1_000, remainingCents: 1_000, daysLeft: 25, notes: null };
    const text = formatAskContext({
      ...base,
      credits: [
        { ...credit, name: "Dining credit", merchantPattern: "five guys|grubhub", appliesToThisMerchant: false },
        { ...credit, name: "Dunkin' credit", merchantPattern: "dunkin", appliesToThisMerchant: true },
        { ...credit, name: "Uber Cash", merchantPattern: null, appliesToThisMerchant: false },
      ],
    });
    expect(text).toContain("Dining credit, $10.00 of $10.00 left, 25 days left; only at merchants matching /five guys|grubhub/i, not this one");
    expect(text).toContain("Dunkin' credit, $10.00 of $10.00 left, 25 days left; APPLIES to this merchant");
    expect(text).toContain("Uber Cash, $10.00 of $10.00 left, 25 days left; merchant eligibility not tracked, see notes");
  });

  it("does not claim a mismatch when no merchant is given", () => {
    const text = formatAskContext({
      ...base,
      merchant: "",
      credits: [{ cardName: "Amex Gold", name: "Dunkin' credit", amountCents: 700, remainingCents: 700, daysLeft: 25, notes: null, merchantPattern: "dunkin", appliesToThisMerchant: false }],
    });
    expect(text).toContain("Dunkin' credit, $7.00 of $7.00 left, 25 days left; only at merchants matching /dunkin/i\n");
  });

  it("says when the category and merchant are unknown", () => {
    const text = formatAskContext({ ...base, merchant: "", category: null, ranking: [], pastPurchases: [] });
    expect(text).toContain("Purchase: (no merchant given), $80.00");
    expect(text).toContain("Category: not known");
    expect(text).not.toContain("Computed value");
    expect(text).not.toContain("Past purchases");
  });
});
