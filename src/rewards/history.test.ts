import { describe, expect, it } from "vitest";
import type { CreditDefinition } from "./credits";
import { cardYears, creditHistory } from "./history";
import { txn } from "./test-helpers";

const travel: CreditDefinition = { id: 1, amountCents: 30_000, period: "cardmember_year", detection: "statement_credit", matchPattern: "travel credit", endsOn: null };
const dunkin: CreditDefinition = { id: 2, amountCents: 700, period: "monthly", detection: "statement_credit", matchPattern: "dunkin", endsOn: null };

describe("creditHistory", () => {
  it("adds statement credits and check-offs per period, capped at the credit amount", () => {
    const history = creditHistory(
      dunkin,
      "2026-09-15",
      "2026-11-20",
      null,
      [txn("a", "2026-09-03", -700, "Dunkin'"), txn("b", "2026-10-03", -500, "Dunkin'"), txn("c", "2026-10-20", -500, "Dunkin'")],
      new Map([["2026-11-01", 700]]),
    );
    expect(history).toEqual([
      { start: "2026-09-01", end: "2026-10-01", amountCents: 700, usedCents: 700, usedOn: "2026-09-03" },
      { start: "2026-10-01", end: "2026-11-01", amountCents: 700, usedCents: 700, usedOn: "2026-10-20" },
      { start: "2026-11-01", end: "2026-12-01", amountCents: 700, usedCents: 700, usedOn: "2026-11-01" },
    ]);
  });

  it("stops at the credit's end date", () => {
    const history = creditHistory({ ...dunkin, endsOn: "2026-10-31" }, "2026-09-01", "2026-12-01", null, [], new Map());
    expect(history.map((p) => p.start)).toEqual(["2026-09-01", "2026-10-01"]);
  });
});

describe("cardYears", () => {
  it("counts a calendar-year credit in the cardmember year it posted in", () => {
    const shops: CreditDefinition = { id: 3, amountCents: 25_000, period: "annual", detection: "statement_credit", matchPattern: "shops at chase", endsOn: null };
    const history = creditHistory(shops, "2025-06-01", "2026-12-01", 6, [txn("a", "2026-10-01", -25_000, "SHOPS AT CHASE $250/YEAR")], new Map());
    expect(cardYears(6, "2025-06-01", "2026-12-01", [history])).toEqual([
      { start: "2025-06-01", end: "2026-06-01", capturedCents: 0 },
      { start: "2026-06-01", end: "2027-06-01", capturedCents: 25_000 },
    ]);
  });

  it("sums each credit period into the cardmember year it was used in", () => {
    const transactions = [
      txn("a", "2025-03-05", -30_000, "TRAVEL CREDIT $300/YEAR"),
      txn("b", "2025-05-20", -700, "Dunkin'"),
      txn("c", "2025-06-02", -700, "Dunkin'"),
      txn("d", "2026-03-06", -12_000, "TRAVEL CREDIT $300/YEAR"),
    ];
    const histories = [travel, dunkin].map((c) => creditHistory(c, "2024-06-01", "2026-04-01", 6, transactions, new Map()));
    expect(cardYears(6, "2024-06-01", "2026-04-01", histories)).toEqual([
      { start: "2024-06-01", end: "2025-06-01", capturedCents: 30_700 },
      { start: "2025-06-01", end: "2026-06-01", capturedCents: 12_700 },
    ]);
  });
});
