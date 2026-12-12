import type { CardTransaction } from "./credits";

export function txn(id: string, date: string, amountCents: number, name: string, extra: Partial<CardTransaction> = {}): CardTransaction {
  return { id, date, amountCents, name, merchantName: null, plaidCategory: null, pending: false, label: null, ...extra };
}
