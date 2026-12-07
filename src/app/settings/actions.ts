"use server";

import { and, eq, ne } from "drizzle-orm";
import { refresh } from "next/cache";
import { getDb } from "@/db";
import { cards, creditDetections, creditPeriods, credits, earnRules, merchantOverrides, programs, redemptions } from "@/db/schema";
import { localToday } from "@/lib/dates";
import { cents, num, oneOf, optCents, optDate, optMonth, optNum, optPattern, optText, text } from "./form";

function attempt(write: () => void): string | null {
  try {
    write();
  } catch (e) {
    return e instanceof Error ? e.message : String(e);
  }
  refresh();
  return null;
}

function redemptionValues(fd: FormData) {
  const low = num(fd, "low");
  const high = num(fd, "high");
  if (high < low) throw new Error("high must be at least low");
  return { name: text(fd, "name"), lowCentsPerPoint: low, highCentsPerPoint: high };
}

export async function addProgram(fd: FormData): Promise<string | null> {
  return attempt(() => {
    getDb().insert(programs).values({ name: text(fd, "name") }).run();
  });
}

export async function addRedemption(programId: number, fd: FormData): Promise<string | null> {
  return attempt(() => {
    getDb().insert(redemptions).values({ programId, ...redemptionValues(fd) }).run();
  });
}

export async function updateRedemption(id: number, fd: FormData): Promise<string | null> {
  return attempt(() => {
    getDb().update(redemptions).set(redemptionValues(fd)).where(eq(redemptions.id, id)).run();
  });
}

export async function setDefaultRedemption(id: number): Promise<string | null> {
  return attempt(() => {
    const db = getDb();
    db.transaction((tx) => {
      const r = tx.select().from(redemptions).where(eq(redemptions.id, id)).get();
      if (!r) throw new Error(`Unknown redemption ${id}`);
      tx.update(redemptions).set({ isDefault: false }).where(and(eq(redemptions.programId, r.programId), ne(redemptions.id, id))).run();
      tx.update(redemptions).set({ isDefault: true }).where(eq(redemptions.id, id)).run();
    });
  });
}

export async function deleteRedemption(id: number): Promise<string | null> {
  return attempt(() => {
    getDb().delete(redemptions).where(eq(redemptions.id, id)).run();
  });
}

function cardValues(fd: FormData) {
  return {
    name: text(fd, "name"),
    issuer: text(fd, "issuer"),
    programId: num(fd, "programId"),
    annualFeeCents: cents(fd, "annualFee"),
    baseMultiplier: num(fd, "baseMultiplier"),
    anniversaryMonth: optMonth(fd, "anniversaryMonth"),
  };
}

export async function addCard(fd: FormData): Promise<string | null> {
  return attempt(() => {
    getDb().insert(cards).values({ ...cardValues(fd), verifiedOn: localToday() }).run();
  });
}

export async function updateCard(id: number, fd: FormData): Promise<string | null> {
  return attempt(() => {
    getDb()
      .update(cards)
      .set({ ...cardValues(fd), active: fd.get("active") === "on" })
      .where(eq(cards.id, id))
      .run();
  });
}

function ruleValues(fd: FormData) {
  return {
    categoryId: text(fd, "categoryId"),
    multiplier: num(fd, "multiplier"),
    annualCapCents: optCents(fd, "annualCap"),
    multiplierAfterCap: optNum(fd, "multiplierAfterCap"),
    notes: optText(fd, "notes"),
    verifiedOn: localToday(),
  };
}

export async function addRule(cardId: number, fd: FormData): Promise<string | null> {
  return attempt(() => {
    getDb().insert(earnRules).values({ cardId, ...ruleValues(fd) }).run();
  });
}

export async function updateRule(id: number, fd: FormData): Promise<string | null> {
  return attempt(() => {
    getDb().update(earnRules).set(ruleValues(fd)).where(eq(earnRules.id, id)).run();
  });
}

export async function deleteRule(id: number): Promise<string | null> {
  return attempt(() => {
    getDb().delete(earnRules).where(eq(earnRules.id, id)).run();
  });
}

function creditValues(fd: FormData) {
  const detection = oneOf(fd, "detection", creditDetections);
  const matchPattern = optPattern(fd, "matchPattern");
  if (detection === "merchant_spend" && !matchPattern) throw new Error("A merchant pattern is required for auto-detection");
  return {
    name: text(fd, "name"),
    amountCents: cents(fd, "amount"),
    period: oneOf(fd, "period", creditPeriods),
    detection,
    matchPattern,
    endsOn: optDate(fd, "endsOn"),
    notes: optText(fd, "notes"),
    verifiedOn: localToday(),
  };
}

export async function addCredit(cardId: number, fd: FormData): Promise<string | null> {
  return attempt(() => {
    getDb().insert(credits).values({ cardId, ...creditValues(fd) }).run();
  });
}

export async function updateCredit(id: number, fd: FormData): Promise<string | null> {
  return attempt(() => {
    getDb().update(credits).set(creditValues(fd)).where(eq(credits.id, id)).run();
  });
}

export async function deleteCredit(id: number): Promise<string | null> {
  return attempt(() => {
    getDb().delete(credits).where(eq(credits.id, id)).run();
  });
}

export async function deleteMerchantOverride(merchantKey: string): Promise<string | null> {
  return attempt(() => {
    getDb().delete(merchantOverrides).where(eq(merchantOverrides.merchantKey, merchantKey)).run();
  });
}
