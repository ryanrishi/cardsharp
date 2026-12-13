import { describe, expect, it } from "vitest";
import { parseSnapshot } from "./snapshot";

const reading = { name: "Uber Cash", usedCents: 500, totalCents: 1500, periodEnd: "2026-12-31" };

describe("parseSnapshot", () => {
  it("accepts a valid snapshot and trims names", () => {
    expect(parseSnapshot({ issuer: "amex", trackers: [{ ...reading, name: "  Uber Cash " }] })).toEqual({ issuer: "amex", trackers: [reading] });
  });

  it("defaults a missing period end to null", () => {
    const rest = { name: reading.name, usedCents: reading.usedCents, totalCents: reading.totalCents };
    expect(parseSnapshot({ issuer: "chase", trackers: [rest] })).toEqual({ issuer: "chase", trackers: [{ ...rest, periodEnd: null }] });
  });

  it("caps used at the total", () => {
    expect(parseSnapshot({ issuer: "amex", trackers: [{ ...reading, usedCents: 2000 }] })).toMatchObject({ trackers: [{ usedCents: 1500 }] });
  });

  it.each([
    [null, "JSON object"],
    [{ issuer: "citi", trackers: [reading] }, "issuer"],
    [{ issuer: "amex", trackers: [] }, "non-empty"],
    [{ issuer: "amex", trackers: [{ ...reading, name: "" }] }, "name"],
    [{ issuer: "amex", trackers: [{ ...reading, totalCents: 0 }] }, "totalCents"],
    [{ issuer: "amex", trackers: [{ ...reading, usedCents: 1.5 }] }, "usedCents"],
    [{ issuer: "amex", trackers: [{ ...reading, usedCents: -1 }] }, "usedCents"],
    [{ issuer: "amex", trackers: [{ ...reading, periodEnd: "12/31/2026" }] }, "periodEnd"],
    [{ issuer: "amex", trackers: [reading, reading] }, "unique"],
    [{ issuer: "amex", trackers: Array.from({ length: 101 }, (_, i) => ({ ...reading, name: `c${i}` })) }, "at most"],
  ])("rejects %j", (body, message) => {
    const result = parseSnapshot(body);
    expect(result).toHaveProperty("error");
    expect((result as { error: string }).error).toContain(message);
  });
});
