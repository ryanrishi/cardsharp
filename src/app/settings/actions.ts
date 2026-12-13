"use server";

import { and, eq, inArray, ne } from "drizzle-orm";
import { refresh } from "next/cache";
import { getDb } from "@/db";
import { cards, creditDetections, creditPeriods, credits, creditUsage, earnRules, issuerTrackers, merchantOverrides, programs, redemptions } from "@/db/schema";
import { localToday } from "@/lib/dates";
import { sendWeeklyDigest } from "@/notify/weekly";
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
    const db = getDb();
    const r = db.select().from(redemptions).where(eq(redemptions.id, id)).get();
    if (r?.isDefault) throw new Error("Make another method the default before you delete this one");
    db.delete(redemptions).where(eq(redemptions.id, id)).run();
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

/** A new anniversary month moves cardmember-year boundaries, so those credits' manual check-offs are cleared. */
export async function updateCard(id: number, fd: FormData): Promise<string | null> {
  return attempt(() => {
    const values = { ...cardValues(fd), active: fd.get("active") === "on" };
    getDb().transaction((tx) => {
      const before = tx.select().from(cards).where(eq(cards.id, id)).get();
      tx.update(cards).set(values).where(eq(cards.id, id)).run();
      if (before && before.anniversaryMonth !== values.anniversaryMonth) {
        const ids = tx
          .select({ id: credits.id })
          .from(credits)
          .where(and(eq(credits.cardId, id), eq(credits.period, "cardmember_year")))
          .all()
          .map((c) => c.id);
        if (ids.length > 0) tx.delete(creditUsage).where(inArray(creditUsage.creditId, ids)).run();
      }
    });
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
  if (detection !== "manual" && !matchPattern) throw new Error("A pattern is required for auto-detection");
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

/** A new period changes the period boundaries, so manual check-offs for the old periods are cleared. */
export async function updateCredit(id: number, fd: FormData): Promise<string | null> {
  return attempt(() => {
    const values = creditValues(fd);
    getDb().transaction((tx) => {
      const before = tx.select().from(credits).where(eq(credits.id, id)).get();
      tx.update(credits).set(values).where(eq(credits.id, id)).run();
      if (before && before.period !== values.period) tx.delete(creditUsage).where(eq(creditUsage.creditId, id)).run();
    });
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

export async function setTrackerCredit(id: number, fd: FormData): Promise<string | null> {
  return attempt(() => {
    getDb().update(issuerTrackers).set({ creditId: optNum(fd, "creditId") }).where(eq(issuerTrackers.id, id)).run();
  });
}

export async function deleteTracker(id: number): Promise<string | null> {
  return attempt(() => {
    getDb().delete(issuerTrackers).where(eq(issuerTrackers.id, id)).run();
  });
}

export async function sendDigestNow(): Promise<string | null> {
  try {
    await sendWeeklyDigest(getDb(), { always: true });
    return null;
  } catch (e) {
    return e instanceof Error ? e.message : String(e);
  }
}
