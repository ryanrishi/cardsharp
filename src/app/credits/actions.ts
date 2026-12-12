"use server";

import { and, eq } from "drizzle-orm";
import { refresh } from "next/cache";
import { getDb } from "@/db";
import { credits, creditUsage, plaidAccounts, transactionLabels, transactions } from "@/db/schema";

export async function setCreditUsed(creditId: number, periodStart: string, used: boolean) {
  const db = getDb();
  if (used) {
    const credit = db.select().from(credits).where(eq(credits.id, creditId)).get();
    if (!credit) throw new Error(`Unknown credit ${creditId}`);
    db.insert(creditUsage)
      .values({ creditId, periodStart, amountCents: credit.amountCents })
      .onConflictDoUpdate({ target: [creditUsage.creditId, creditUsage.periodStart], set: { amountCents: credit.amountCents } })
      .run();
  } else {
    db.delete(creditUsage).where(and(eq(creditUsage.creditId, creditId), eq(creditUsage.periodStart, periodStart))).run();
  }
  refresh();
}

/** `choice` is "offer", "ignore", or "credit:<id>". */
export async function labelTransaction(transactionId: string, choice: string) {
  const db = getDb();
  const [kind, id] = choice.split(":");
  let creditId: number | null = null;
  if (kind === "credit") {
    creditId = Number(id);
    const credit = db.select().from(credits).where(eq(credits.id, creditId)).get();
    const account = db
      .select({ cardId: plaidAccounts.cardId })
      .from(transactions)
      .innerJoin(plaidAccounts, eq(plaidAccounts.id, transactions.accountId))
      .where(eq(transactions.id, transactionId))
      .get();
    if (!credit || credit.cardId !== account?.cardId) throw new Error(`Credit ${id} is not on this transaction's card`);
  } else if (kind !== "offer" && kind !== "ignore") {
    throw new Error(`Unknown label ${choice}`);
  }
  db.insert(transactionLabels)
    .values({ transactionId, kind, creditId })
    .onConflictDoUpdate({ target: transactionLabels.transactionId, set: { kind, creditId } })
    .run();
  refresh();
}

export async function clearTransactionLabel(transactionId: string) {
  getDb().delete(transactionLabels).where(eq(transactionLabels.transactionId, transactionId)).run();
  refresh();
}
