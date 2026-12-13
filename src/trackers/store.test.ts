import { describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { openDb } from "@/db";
import { issuerTrackers } from "@/db/schema";
import { matchCredit } from "./match";
import { saveSnapshot } from "./store";

const candidates = [
  { id: 1, name: "Dining credit", amountCents: 1000, cardIssuer: "American Express" },
  { id: 2, name: "Dunkin' credit", amountCents: 700, cardIssuer: "American Express" },
  { id: 3, name: "Lyft credit", amountCents: 1000, cardIssuer: "Chase" },
  { id: 4, name: "Exclusive Tables dining credit", amountCents: 15000, cardIssuer: "Chase" },
];

describe("matchCredit", () => {
  it("matches by shared words within the issuer", () => {
    expect(matchCredit("amex", { name: "$120 Dining Credit", totalCents: 1000 }, candidates)).toBe(1);
    expect(matchCredit("amex", { name: "Dunkin' Credit", totalCents: 700 }, candidates)).toBe(2);
    expect(matchCredit("chase", { name: "Dining credit", totalCents: 15000 }, candidates)).toBe(4);
  });

  it("returns null when no name shares a word", () => {
    expect(matchCredit("amex", { name: "Uber Cash", totalCents: 1500 }, candidates)).toBeNull();
    expect(matchCredit("amex", { name: "Lyft", totalCents: 1000 }, candidates)).toBeNull();
  });
});

describe("saveSnapshot", () => {
  it("auto-links new trackers and keeps a fixed link on later snapshots", () => {
    const db = openDb(":memory:");
    const first = saveSnapshot(db, { issuer: "amex", trackers: [{ name: "Dunkin' Credit", usedCents: 0, totalCents: 700, periodEnd: null }] }, new Date("2026-12-01T00:00:00Z"));
    expect(first).toEqual([{ name: "Dunkin' Credit", credit: "Dunkin' credit" }]);

    db.update(issuerTrackers).set({ creditId: null }).run();
    const second = saveSnapshot(db, { issuer: "amex", trackers: [{ name: "Dunkin' Credit", usedCents: 700, totalCents: 700, periodEnd: null }] }, new Date("2026-12-02T00:00:00Z"));
    expect(second).toEqual([{ name: "Dunkin' Credit", credit: null }]);

    const row = db.select().from(issuerTrackers).where(eq(issuerTrackers.name, "Dunkin' Credit")).get();
    expect(row).toMatchObject({ usedCents: 700, seenAt: "2026-12-02T00:00:00.000Z", creditId: null });
  });
});
