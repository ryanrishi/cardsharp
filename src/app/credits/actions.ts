"use server";

import { and, eq } from "drizzle-orm";
import { refresh } from "next/cache";
import { getDb } from "@/db";
import { credits, creditUsage } from "@/db/schema";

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
