import { describe, expect, it } from "vitest";
import { preferIssuer, type StoredTracker } from "./view";

const tracker = (seenAt: string, periodEnd: string | null = null): StoredTracker => ({ issuer: "amex", usedCents: 500, totalCents: 1000, periodEnd, seenAt });

describe("preferIssuer", () => {
  it("prefers a reading from this period that is newer than every matched purchase", () => {
    expect(preferIssuer(tracker("2026-12-10T12:00:00"), "2026-12-12", "2026-12-01", ["2026-12-03"])).toBe(true);
  });

  it("ignores a reading from the same day as a matched transaction", () => {
    expect(preferIssuer(tracker("2026-12-03T08:00:00"), "2026-12-12", "2026-12-01", ["2026-12-03"])).toBe(false);
  });

  it("ignores a reading from an earlier period", () => {
    expect(preferIssuer(tracker("2026-11-30T12:00:00"), "2026-12-12", "2026-12-01", [])).toBe(false);
  });

  it("ignores a reading older than a matched purchase", () => {
    expect(preferIssuer(tracker("2026-12-02T12:00:00"), "2026-12-12", "2026-12-01", ["2026-12-05"])).toBe(false);
  });

  it("ignores a reading whose issuer period has ended", () => {
    expect(preferIssuer(tracker("2026-12-02T12:00:00", "2026-12-05"), "2026-12-12", "2026-12-01", [])).toBe(false);
  });
});
