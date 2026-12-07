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
