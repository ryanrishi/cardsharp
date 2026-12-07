import { describe, expect, it } from "vitest";
import { earn, missedValueCents, rankCards, type RewardCard } from "./earn";

const reserve: RewardCard = {
  id: 1,
  name: "Reserve",
  active: true,
  baseMultiplier: 1,
  centsPerPoint: { low: 1, high: 2 },
  rules: [
    { categoryId: "dining", multiplier: 3, annualCapCents: null, multiplierAfterCap: null },
    { categoryId: "flights", multiplier: 4, annualCapCents: null, multiplierAfterCap: null },
  ],
};

const gold: RewardCard = {
  id: 2,
  name: "Gold",
  active: true,
  baseMultiplier: 1,
  centsPerPoint: { low: 1.2, high: 1.2 },
  rules: [
    { categoryId: "dining", multiplier: 4, annualCapCents: 5_000_000, multiplierAfterCap: 1 },
    { categoryId: "groceries", multiplier: 4, annualCapCents: 2_500_000, multiplierAfterCap: null },
  ],
};

describe("earn", () => {
  it("uses the category multiplier and the midpoint of the cpp range", () => {
    const e = earn(reserve, "dining", 10_000);
    expect(e.points).toBe(300);
    expect(e.valueCents).toBe(450);
    expect(e.lowValueCents).toBe(300);
    expect(e.highValueCents).toBe(600);
  });

  it("uses the base multiplier when no rule matches", () => {
    expect(earn(reserve, "other", 10_000).points).toBe(100);
  });

  it("splits a purchase that crosses the annual cap", () => {
    const e = earn(gold, "groceries", 10_000, 2_495_000);
    expect(e.points).toBe(50 * 4 + 50 * 1);
  });

  it("uses the after-cap multiplier when the cap is used up", () => {
    expect(earn(gold, "dining", 10_000, 5_000_000).points).toBe(100);
  });

  it("earns nothing on refunds and credits", () => {
    expect(earn(gold, "dining", -2_000).valueCents).toBe(0);
  });
});

describe("rankCards", () => {
  it("orders cards by dollar value, not by multiplier", () => {
    const ranked = rankCards([gold, reserve], "dining", 10_000);
    expect(ranked.map((e) => e.card.name)).toEqual(["Gold", "Reserve"]);
    expect(ranked[0].valueCents).toBeCloseTo(480);
  });

  it("takes cap usage into account", () => {
    const capUsage = (cardId: number) => (cardId === gold.id ? 5_000_000 : 0);
    const ranked = rankCards([gold, reserve], "dining", 10_000, capUsage);
    expect(ranked[0].card.name).toBe("Reserve");
  });
});

describe("missedValueCents", () => {
  it("is the gap between the best card and the card used", () => {
    expect(missedValueCents([gold, reserve], reserve.id, "dining", 10_000)).toBeCloseTo(30);
  });

  it("is zero when the best card was used", () => {
    expect(missedValueCents([gold, reserve], reserve.id, "flights", 10_000)).toBe(0);
  });

  it("is zero for an unknown card", () => {
    expect(missedValueCents([gold, reserve], 99, "dining", 10_000)).toBe(0);
  });
});
