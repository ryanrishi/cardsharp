import { describe, expect, it } from "vitest";
import type { CreditDefinition } from "./credits";
import { inbox, looksLikeRefund, merchantStems, offersByYear } from "./inbox";
import { txn } from "./test-helpers";

describe("merchantStems", () => {
  it("drops processor prefixes, punctuation, and store numbers", () => {
    expect(merchantStems({ name: "SP HARBOR GOODS", merchantName: null })).toEqual(["harbor"]);
    expect(merchantStems({ name: "Harbor Goods", merchantName: null })).toEqual(["harbor"]);
    expect(merchantStems({ name: "DD *DOORDASH SOMEPLACE", merchantName: "DoorDash" })).toEqual(["doorda", "doorda"]);
    expect(merchantStems({ name: "SPOTIFY USA", merchantName: null })).toEqual(["spotif"]);
    expect(merchantStems({ name: "SHOPSATCHASE*Widget", merchantName: null })).toEqual(["widget"]);
  });
});

describe("looksLikeRefund", () => {
  const purchase = txn("p", "2026-05-17", 6000, "ACME OUTFITTERS #12");

  it("is a refund when an earlier purchase at the same merchant covers the amount", () => {
    expect(looksLikeRefund(txn("r", "2026-06-04", -6000, "SP ACME OUTFITTERS"), [purchase])).toBe(true);
    expect(looksLikeRefund(txn("r", "2026-06-04", -3333, "ACME OUTFITTERS"), [purchase])).toBe(true);
  });

  it("is not a refund without such a purchase", () => {
    expect(looksLikeRefund(txn("r", "2026-06-04", -9000, "ACME OUTFITTERS"), [purchase])).toBe(false);
    expect(looksLikeRefund(txn("r", "2026-06-04", -500, "OTHER SHOP"), [purchase])).toBe(false);
    expect(looksLikeRefund(txn("r", "2026-12-04", -500, "ACME OUTFITTERS"), [purchase])).toBe(false);
    expect(looksLikeRefund(txn("r", "2026-05-16", -500, "ACME OUTFITTERS"), [purchase])).toBe(false);
  });

  it("treats a whole-dollar amount that equals no purchase as a likely offer", () => {
    expect(looksLikeRefund(txn("r", "2026-06-04", -2500, "ACME OUTFITTERS"), [purchase])).toBe(false);
  });

  it("matches on Plaid's merchant name too", () => {
    const aesop = txn("p", "2026-10-20", 20_000, "SHOPSATCHASE*Widget", { merchantName: "Widget" });
    expect(looksLikeRefund(txn("r", "2026-10-22", -4321, "SHOPSATCHASE*Widget"), [aesop])).toBe(true);
    expect(looksLikeRefund(txn("r", "2026-10-22", -4321, "SHOPSATCHASE*Other"), [aesop])).toBe(false);
  });
});

describe("inbox", () => {
  const resy: CreditDefinition = { id: 1, amountCents: 5000, period: "semiannual", detection: "statement_credit", matchPattern: "resy credit", endsOn: null };

  it("keeps only unexplained credits", () => {
    const transactions = [
      txn("purchase", "2026-05-01", 6000, "ACME OUTFITTERS"),
      txn("refund", "2026-05-03", -6000, "ACME OUTFITTERS"),
      txn("payment", "2026-05-04", -100_000, "AUTOPAY PAYMENT - THANK YOU", { plaidCategory: "LOAN_PAYMENTS_CREDIT_CARD_PAYMENT" }),
      txn("resy", "2026-05-05", -5000, "AMEX RESY CREDIT"),
      txn("chase-offer", "2026-05-06", -2000, "Offer:Example"),
      txn("pending", "2026-05-07", -2000, "BLOOM FLOWERS", { pending: true }),
      txn("labeled", "2026-05-08", -2000, "BLOOM FLOWERS", { label: { kind: "ignore", creditId: null } }),
      txn("unknown", "2026-05-09", -2000, "BLOOM FLOWERS"),
    ];
    expect(inbox(transactions, [resy]).map((t) => t.id)).toEqual(["unknown"]);
  });
});

describe("offersByYear", () => {
  it("adds Chase Offers and labeled offer savings per year, and skips offers labeled otherwise", () => {
    const transactions = [
      txn("a", "2025-02-21", -1500, "Offer:Acme"),
      txn("b", "2025-03-30", -2000, "Offer:Example", { label: { kind: "ignore", creditId: null } }),
      txn("c", "2026-08-16", -2000, "BLOOM FLOWERS", { label: { kind: "offer", creditId: null } }),
      txn("d", "2026-08-17", -2500, "ACME OUTFITTERS"),
    ];
    expect(offersByYear(transactions)).toEqual([
      { year: "2026", savedCents: 2000, count: 1 },
      { year: "2025", savedCents: 1500, count: 1 },
    ]);
  });
});
