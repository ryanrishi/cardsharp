"use server";

import { eq } from "drizzle-orm";
import { refresh } from "next/cache";
import { getDb } from "@/db";
import { merchantOverrides, plaidAccounts, plaidItems, transactions } from "@/db/schema";
import { decrypt, encrypt, encryptionKey } from "@/lib/crypto";
import { plaid } from "./client";
import { syncAllOnce, syncItem, upsertCreditAccounts } from "./sync";

export async function createLinkToken(itemId?: string): Promise<string> {
  const base = {
    client_name: "cardsharp",
    language: "en",
    country_codes: ["US" as const],
    user: { client_user_id: "cardsharp-owner" },
  };

  if (itemId) {
    const item = getDb().select().from(plaidItems).where(eq(plaidItems.id, itemId)).get();
    if (!item) throw new Error(`Unknown Plaid item ${itemId}`);
    const res = await plaid().link.createToken({ ...base, access_token: decrypt(item.accessTokenEnc) });
    return res.link_token;
  }

  encryptionKey();
  const res = await plaid().link.createToken({
    ...base,
    products: ["transactions"],
    transactions: { days_requested: 730 },
    account_filters: { credit: { account_subtypes: ["credit card"] } },
  });
  return res.link_token;
}

export async function linkItem(publicToken: string, institutionName: string) {
  const db = getDb();
  const client = plaid();
  const { access_token, item_id } = await client.item.exchangePublicToken({ public_token: publicToken });
  db.insert(plaidItems).values({ id: item_id, institutionName, accessTokenEnc: encrypt(access_token) }).run();

  const accounts = await client.accounts.get({ access_token }).then((r) => r.accounts, () => []);
  upsertCreditAccounts(db, item_id, accounts);

  await syncItem(db, client, item_id).catch(() => undefined);
  refresh();
}

export async function itemReconnected(itemId: string) {
  await syncItem(getDb(), plaid(), itemId).catch(() => undefined);
  refresh();
}

export async function syncNow() {
  await syncAllOnce(getDb(), plaid());
  refresh();
}

export async function setAccountCard(accountId: string, cardId: number | null) {
  getDb().update(plaidAccounts).set({ cardId }).where(eq(plaidAccounts.id, accountId)).run();
  refresh();
}

export async function setTransactionCategory(transactionId: string, categoryId: string | null) {
  getDb().update(transactions).set({ overrideCategoryId: categoryId }).where(eq(transactions.id, transactionId)).run();
  refresh();
}

export async function setMerchantCategory(merchantKey: string, categoryId: string | null) {
  const db = getDb();
  if (categoryId) {
    db.insert(merchantOverrides)
      .values({ merchantKey, categoryId })
      .onConflictDoUpdate({ target: merchantOverrides.merchantKey, set: { categoryId } })
      .run();
  } else {
    db.delete(merchantOverrides).where(eq(merchantOverrides.merchantKey, merchantKey)).run();
  }
  refresh();
}
