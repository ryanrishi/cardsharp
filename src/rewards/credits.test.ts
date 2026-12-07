import { describe, expect, it } from "vitest";
import { creditStatus, matchesCredit, periodFor, type CreditDefinition } from "./credits";

describe("periodFor", () => {
  it("monthly", () => {
    expect(periodFor("monthly", "2026-12-06", null)).toEqual({ start: "2026-12-01", end: "2027-01-01" });
  });

  it("semiannual", () => {
    expect(periodFor("semiannual", "2026-06-30", null)).toEqual({ start: "2026-01-01", end: "2026-07-01" });
    expect(periodFor("semiannual", "2026-07-01", null)).toEqual({ start: "2026-07-01", end: "2027-01-01" });
  });

  it("annual", () => {
    expect(periodFor("annual", "2026-12-06", null)).toEqual({ start: "2026-01-01", end: "2027-01-01" });
  });

  it("cardmember year starts in the anniversary month", () => {
    expect(periodFor("cardmember_year", "2026-12-06", 6)).toEqual({ start: "2026-06-01", end: "2027-06-01" });
    expect(periodFor("cardmember_year", "2026-03-01", 6)).toEqual({ start: "2025-06-01", end: "2026-06-01" });
  });

  it("cardmember year without an anniversary month is a calendar year", () => {
    expect(periodFor("cardmember_year", "2026-12-06", null)).toEqual({ start: "2026-01-01", end: "2027-01-01" });
  });
});

describe("matchesCredit", () => {
  it("matches the raw name or the merchant name, ignoring case", () => {
    expect(matchesCredit("dunkin", { name: "DUNKIN #3456", merchantName: null })).toBe(true);
    expect(matchesCredit("grubhub|five guys", { name: "SQ *FG 123", merchantName: "Five Guys" })).toBe(true);
    expect(matchesCredit("dunkin", { name: "STARBUCKS", merchantName: "Starbucks" })).toBe(false);
  });
});

describe("creditStatus", () => {
  const dunkin: CreditDefinition = { id: 1, amountCents: 700, period: "monthly", detection: "merchant_spend", matchPattern: "dunkin", endsOn: null };
  const purchase = (id: string, date: string, amountCents: number, name = "DUNKIN #1", pending = false) => ({
    id,
    date,
    amountCents,
    name,
    merchantName: null,
    pending,
  });

  it("adds matching purchases in the current period, up to the credit amount", () => {
    const s = creditStatus(
      dunkin,
      "2026-12-06",
      null,
      [purchase("a", "2026-12-02", 450), purchase("b", "2026-12-04", 450), purchase("c", "2026-11-30", 450), purchase("d", "2026-12-03", 999, "STARBUCKS")],
      0,
    );
    expect(s.matches.map((m) => m.id)).toEqual(["a", "b"]);
    expect(s.usedCents).toBe(700);
    expect(s.remainingCents).toBe(0);
    expect(s.daysLeft).toBe(26);
  });

  it("does not count pending authorizations", () => {
    expect(creditStatus(dunkin, "2026-12-06", null, [purchase("a", "2026-12-05", 450, "DUNKIN #1", true)], 0).usedCents).toBe(0);
  });

  it("counts days to the benefit end when it comes before the reset", () => {
    const hotels: CreditDefinition = { id: 3, amountCents: 25_000, period: "annual", detection: "manual", matchPattern: null, endsOn: "2026-12-20" };
    expect(creditStatus(hotels, "2026-12-13", null, [], 0).daysLeft).toBe(8);
  });

  it("ignores refunds", () => {
    expect(creditStatus(dunkin, "2026-12-06", null, [purchase("a", "2026-12-02", -450)], 0).usedCents).toBe(0);
  });

  it("uses manual check-off for manual credits", () => {
    const uber: CreditDefinition = { id: 2, amountCents: 1000, period: "monthly", detection: "manual", matchPattern: null, endsOn: null };
    expect(creditStatus(uber, "2026-12-06", null, [], 0).remainingCents).toBe(1000);
    expect(creditStatus(uber, "2026-12-06", null, [], 1000).remainingCents).toBe(0);
  });
});
