import { describe, expect, it } from "vitest";
import { isPurchase, merchantKey, resolveCategory } from "./category";

const categoryMap = new Map([["FOOD_AND_DRINK_GROCERIES", "groceries"]]);
const merchantOverrides = new Map([["costco", "other"]]);
const base = { name: "COSTCO WHSE #123", merchantName: "Costco", plaidCategory: "FOOD_AND_DRINK_GROCERIES", overrideCategoryId: null };

describe("merchantKey", () => {
  it("uses the merchant name, normalized", () => {
    expect(merchantKey({ name: "x", merchantName: "  Whole   Foods " })).toBe("whole foods");
  });

  it("falls back to the raw name", () => {
    expect(merchantKey({ name: "SQ *CAFE", merchantName: null })).toBe("sq *cafe");
  });
});

describe("resolveCategory", () => {
  it("prefers the transaction override", () => {
    expect(resolveCategory({ ...base, overrideCategoryId: "dining" }, merchantOverrides, categoryMap)).toBe("dining");
  });

  it("then the merchant override", () => {
    expect(resolveCategory(base, merchantOverrides, categoryMap)).toBe("other");
  });

  it("then the Plaid category map", () => {
    expect(resolveCategory(base, new Map(), categoryMap)).toBe("groceries");
  });

  it("falls back to other", () => {
    expect(resolveCategory({ ...base, plaidCategory: "LOAN_PAYMENTS_CREDIT_CARD_PAYMENT" }, new Map(), categoryMap)).toBe("other");
  });
});

describe("isPurchase", () => {
  it("accepts a positive amount in a spending category", () => {
    expect(isPurchase({ amountCents: 500, plaidCategory: "FOOD_AND_DRINK_COFFEE" })).toBe(true);
    expect(isPurchase({ amountCents: 500, plaidCategory: null })).toBe(true);
  });

  it("rejects refunds, statement credits, payments, and transfers", () => {
    expect(isPurchase({ amountCents: -500, plaidCategory: "FOOD_AND_DRINK_COFFEE" })).toBe(false);
    expect(isPurchase({ amountCents: 207_850, plaidCategory: "LOAN_PAYMENTS_OTHER_PAYMENT" })).toBe(false);
    expect(isPurchase({ amountCents: 1_000, plaidCategory: "TRANSFER_OUT_ACCOUNT_TRANSFER" })).toBe(false);
  });
});
