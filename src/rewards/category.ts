export type Categorizable = {
  name: string;
  merchantName: string | null;
  plaidCategory: string | null;
  overrideCategoryId: string | null;
};

export function merchantKey(t: Pick<Categorizable, "name" | "merchantName">): string {
  return (t.merchantName ?? t.name).trim().toLowerCase().replace(/\s+/g, " ");
}

export function resolveCategory(
  t: Categorizable,
  merchantOverrides: ReadonlyMap<string, string>,
  categoryMap: ReadonlyMap<string, string>,
): string {
  return (
    t.overrideCategoryId ??
    merchantOverrides.get(merchantKey(t)) ??
    (t.plaidCategory ? categoryMap.get(t.plaidCategory) : undefined) ??
    "other"
  );
}

const nonPurchasePrefixes = ["LOAN_PAYMENTS_", "TRANSFER_IN_", "TRANSFER_OUT_", "BANK_FEES_"];

export function isPurchase(t: { amountCents: number; plaidCategory: string | null }): boolean {
  return t.amountCents > 0 && !nonPurchasePrefixes.some((p) => t.plaidCategory?.startsWith(p));
}
