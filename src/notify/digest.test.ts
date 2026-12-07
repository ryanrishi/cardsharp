import { describe, expect, it } from "vitest";
import type { Earning, RewardCard } from "@/rewards/earn";
import { formatDigest } from "./digest";

const card = (name: string) => ({ name }) as RewardCard;
const earning = (name: string, valueCents: number) => ({ card: card(name), valueCents }) as Earning;
const miss = (merchant: string, missedCents: number) => ({
  id: merchant,
  date: "2026-12-01",
  amountCents: 5_000,
  cardId: 1,
  categoryId: "dining",
  used: earning("Reserve", 0),
  best: earning("Gold", missedCents),
  missedCents,
  merchant,
});

describe("formatDigest", () => {
  it("returns null when there is nothing to report", () => {
    expect(formatDigest({ misses: [miss("KFC", 0)], expiringCredits: [], itemErrors: [] })).toBeNull();
  });

  it("lists the top 3 misses, expiring credits, and items to reconnect", () => {
    const text = formatDigest({
      misses: [miss("A", 100), miss("B", 400), miss("C", 200), miss("D", 300)],
      expiringCredits: [
        { name: "Resy credit", cardName: "Gold", remainingCents: 5_000, daysLeft: 9 },
        { name: "Dunkin' credit", cardName: "Gold", remainingCents: 700, daysLeft: 3 },
      ],
      itemErrors: [{ institutionName: "Chase", status: "login_required" }],
    });
    expect(text).toBe(
      [
        "Missed $10.00 in the last 7 days:",
        "• B $50.00: Gold, not Reserve (+$4.00)",
        "• D $50.00: Gold, not Reserve (+$3.00)",
        "• C $50.00: Gold, not Reserve (+$2.00)",
        "",
        "Credits expiring soon:",
        "• Dunkin' credit (Gold): $7.00 left, 3 days",
        "• Resy credit (Gold): $50.00 left, 9 days",
        "",
        "Reconnect: Chase",
      ].join("\n"),
    );
  });
});
