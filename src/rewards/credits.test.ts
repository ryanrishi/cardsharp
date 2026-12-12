import { describe, expect, it } from "vitest";
import { creditStatus, matchesCredit, periodFor, periodsBetween, type CreditDefinition } from "./credits";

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

describe("periodsBetween", () => {
  it("lists every period from the one that contains `from` through the one that contains `to`", () => {
    expect(periodsBetween("semiannual", "2025-03-15", "2026-07-01", null).map((p) => p.start)).toEqual(["2025-01-01", "2025-07-01", "2026-01-01", "2026-07-01"]);
    expect(periodsBetween("cardmember_year", "2024-12-12", "2026-12-12", 6).map((p) => p.start)).toEqual(["2024-06-01", "2025-06-01", "2026-06-01"]);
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
    plaidCategory: null,
    pending,
    label: null,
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

  const resy: CreditDefinition = { id: 4, amountCents: 5000, period: "semiannual", detection: "statement_credit", matchPattern: "resy credit", endsOn: null };

  it("counts matching statement credits by their absolute amount", () => {
    const s = creditStatus(
      resy,
      "2026-03-20",
      null,
      [purchase("a", "2026-03-10", -3000, "AMEX RESY CREDIT"), purchase("b", "2026-03-10", -2000, "AMEX RESY CREDIT"), purchase("c", "2026-03-01", 9000, "RESY NYC")],
      0,
    );
    expect(s.matches.map((m) => m.id)).toEqual(["a", "b"]);
    expect(s.usedCents).toBe(5000);
  });

  it("does not count purchases toward a statement credit", () => {
    expect(creditStatus(resy, "2026-03-20", null, [purchase("a", "2026-03-01", 9000, "RESY CREDIT CARD SHOP")], 0).usedCents).toBe(0);
  });

  it("counts a transaction the owner labeled with the credit, and not one labeled with another credit", () => {
    const labeled = (id: string, creditId: number) => ({ ...purchase(id, "2026-03-05", -2000, "AMEX RESY CREDIT"), label: { kind: "credit" as const, creditId } });
    const s = creditStatus(resy, "2026-03-20", null, [labeled("a", 4), labeled("b", 9)], 0);
    expect(s.matches.map((m) => m.id)).toEqual(["a"]);
    expect(s.usedCents).toBe(2000);
  });

  it("does not count Chase Offers or lines after the credit ends", () => {
    expect(creditStatus(resy, "2026-03-20", null, [purchase("a", "2026-03-05", -2000, "Offer:Resy credit")], 0).usedCents).toBe(0);
    const ended = { ...resy, endsOn: "2026-03-01" };
    expect(creditStatus(ended, "2026-03-01", null, [purchase("a", "2026-03-05", -2000, "AMEX RESY CREDIT")], 0).usedCents).toBe(0);
  });

  it("does not count a matching transaction the owner ignored", () => {
    const ignored = { ...purchase("a", "2026-03-05", -2000, "AMEX RESY CREDIT"), label: { kind: "ignore" as const, creditId: null } };
    expect(creditStatus(resy, "2026-03-20", null, [ignored], 0).usedCents).toBe(0);
  });
});
