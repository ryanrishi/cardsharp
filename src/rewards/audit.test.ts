import { describe, expect, it } from "vitest";
import { audit } from "./audit";
import type { RewardCard } from "./earn";

const flat: RewardCard = {
  id: 1,
  name: "Flat",
  active: true,
  baseMultiplier: 2,
  centsPerPoint: { low: 1, high: 1 },
  rules: [],
};

const capped: RewardCard = {
  id: 2,
  name: "Capped",
  active: true,
  baseMultiplier: 1,
  centsPerPoint: { low: 1, high: 1 },
  rules: [{ categoryId: "groceries", multiplier: 4, annualCapCents: 10_000, multiplierAfterCap: 1 }],
};

const tx = (id: string, date: string, cardId: number, amountCents = 10_000) => ({
  id,
  date,
  amountCents,
  cardId,
  categoryId: "groceries",
});

describe("audit", () => {
  it("reports the missed value when the wrong card was used", () => {
    const [row] = audit([tx("a", "2026-01-05", flat.id)], [flat, capped]);
    expect(row.best.card.name).toBe("Capped");
    expect(row.missedCents).toBe(200);
  });

  it("fills the annual cap with earlier purchases on the same card", () => {
    const rows = audit([tx("a", "2026-01-05", capped.id), tx("b", "2026-02-05", capped.id)], [flat, capped]);
    expect(rows[0].missedCents).toBe(0);
    expect(rows[1].best.card.name).toBe("Flat");
    expect(rows[1].missedCents).toBe(100);
  });

  it("resets the cap each calendar year", () => {
    const rows = audit([tx("a", "2026-12-30", capped.id), tx("b", "2027-01-02", capped.id)], [flat, capped]);
    expect(rows[1].missedCents).toBe(0);
  });

  it("skips transactions on accounts without a card", () => {
    expect(audit([tx("a", "2026-01-05", 99)], [flat, capped])).toEqual([]);
  });

  it("counts purchases on an inactive card but never recommends it", () => {
    const retired = { ...capped, active: false };
    const [onRetired] = audit([tx("a", "2026-01-05", retired.id)], [flat, retired]);
    expect(onRetired.missedCents).toBe(0);
    expect(onRetired.best.card.name).toBe("Capped");

    const [onFlat] = audit([tx("b", "2026-01-05", flat.id)], [flat, retired]);
    expect(onFlat.missedCents).toBe(0);
  });
});
