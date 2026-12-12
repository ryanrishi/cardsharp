import fs from "node:fs";
import path from "node:path";
import { eq, sql } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { openDb } from "./index";
import { seed } from "./seed";
import * as schema from "./schema";

describe("openDb", () => {
  it("migrates and seeds a new database once", () => {
    const db = openDb(":memory:");
    seed(db);

    const cards = db.query.cards.findMany({ with: { earnRules: true, credits: true } }).sync();
    expect(cards.map((c) => c.name).sort()).toEqual(["Amex Gold", "Chase Sapphire Reserve"]);
    expect(cards.every((c) => c.earnRules.length > 0 && c.credits.length > 0)).toBe(true);
    expect(db.select().from(schema.programs).all()).toHaveLength(2);
    expect(db.select().from(schema.redemptions).all().filter((r) => r.isDefault)).toHaveLength(2);
  });
});

describe("0003_statement_credits", () => {
  const dataStatements = fs
    .readFileSync(path.join(process.cwd(), "drizzle/0003_statement_credits.sql"), "utf8")
    .split("--> statement-breakpoint")
    .filter((s) => !s.includes("CREATE TABLE"));

  it("moves untouched seeded credits to statement-credit detection and keeps owner edits and check-offs", () => {
    const db = openDb(":memory:");
    const credit = (name: string) => db.select().from(schema.credits).where(eq(schema.credits.name, name)).get()!;
    db.run(sql`UPDATE credits SET detection = 'manual', match_pattern = NULL WHERE name IN ('Travel credit', 'Resy credit')`);
    db.run(sql`UPDATE credits SET detection = 'merchant_spend', match_pattern = 'grubhub|my own pattern' WHERE name = 'Dining credit'`);
    db.run(sql`UPDATE credits SET detection = 'merchant_spend' WHERE name = 'Dunkin'' credit'`);
    db.run(sql`DELETE FROM credits WHERE name = 'Shops at Chase credit'`);
    db.insert(schema.creditUsage).values({ creditId: credit("Resy credit").id, periodStart: "2026-07-01", amountCents: 5000 }).run();

    for (const s of [...dataStatements, ...dataStatements]) db.run(sql.raw(s));

    expect(credit("Travel credit")).toMatchObject({ detection: "statement_credit", matchPattern: "travel credit" });
    expect(credit("Resy credit")).toMatchObject({ detection: "statement_credit", matchPattern: "resy credit" });
    expect(credit("Dunkin' credit")).toMatchObject({ detection: "statement_credit", matchPattern: "dunkin" });
    expect(credit("Dining credit")).toMatchObject({ detection: "merchant_spend", matchPattern: "grubhub|my own pattern" });
    expect(db.select().from(schema.credits).where(eq(schema.credits.name, "Shops at Chase credit")).all()).toHaveLength(1);
    expect(db.select().from(schema.creditUsage).all()).toHaveLength(1);
  });

  it("matches the old seeded dining pattern exactly", () => {
    const db = openDb(":memory:");
    db.run(sql`UPDATE credits SET detection = 'merchant_spend', notes = 'Enrollment required', match_pattern = ${"grubhub|seamless|buffalo wild wings|five guys|cheesecake factory|\\bwonder\\b"} WHERE name = 'Dining credit'`);
    for (const s of dataStatements) db.run(sql.raw(s));
    const dining = db.select().from(schema.credits).where(eq(schema.credits.name, "Dining credit")).get()!;
    expect(dining).toMatchObject({ detection: "statement_credit", matchPattern: "dining credit", notes: expect.stringContaining("Grubhub") });
  });
});
