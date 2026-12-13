// @vitest-environment happy-dom
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { extractTrackers, isTrackerPage } from "../extract.js";

const today = new Date(2026, 11, 13);

function page(fixture: string) {
  return new DOMParser().parseFromString(fs.readFileSync(path.join(import.meta.dirname, fixture), "utf8"), "text/html");
}

describe("Amex", () => {
  it("reads every tracker from the progress bars", () => {
    expect(extractTrackers(page("amex-activity.html"), "amex", today)).toEqual([
      { name: "$100 Resy Credit", usedCents: 2500, totalCents: 5000, periodEnd: "2026-12-31" },
      { name: "$84 Dunkin' Credit", usedCents: 300, totalCents: 700, periodEnd: "2026-12-31" },
    ]);
  });

  it("falls back to the received and to-go labels when a bar has no max", () => {
    const doc = page("amex-activity.html");
    doc.querySelectorAll("progress").forEach((p) => p.removeAttribute("max"));
    expect(extractTrackers(doc, "amex", today)).toEqual([{ name: "$84 Dunkin' Credit", usedCents: 300, totalCents: 700, periodEnd: "2026-12-31" }]);
  });

  it("falls back to the labels when a bar is missing", () => {
    const doc = page("amex-activity.html");
    doc.querySelectorAll("progress").forEach((p) => p.remove());
    expect(extractTrackers(doc, "amex", today)).toEqual([{ name: "$84 Dunkin' Credit", usedCents: 300, totalCents: 700, periodEnd: "2026-12-31" }]);
  });

  it("puts a month later than today's month in the previous year", () => {
    expect(extractTrackers(page("amex-activity.html"), "amex", new Date(2027, 0, 2))).toMatchObject([
      { periodEnd: "2026-12-31" },
      { periodEnd: "2026-12-31" },
    ]);
  });

  it("finds nothing on a page without trackers", () => {
    expect(extractTrackers(page("chase-dining-detail.html"), "amex", today)).toEqual([]);
  });
});

describe("Chase", () => {
  it("reads a detail page with a good-through date", () => {
    expect(extractTrackers(page("chase-dining-detail.html"), "chase")).toEqual([
      { name: "$300 Annual Dining Credit", usedCents: 4000, totalCents: 15000, periodEnd: "2026-12-31" },
    ]);
  });

  it("ends the period the day before a renew date", () => {
    expect(extractTrackers(page("chase-travel-detail.html"), "chase")).toEqual([
      { name: "$300 Annual Travel Credit", usedCents: 30000, totalCents: 30000, periodEnd: "2027-03-14" },
    ]);
  });

  it("finds nothing when the amounts are missing", () => {
    const doc = page("chase-dining-detail.html");
    doc.querySelector('[data-testid="benefit-status-tracker-container"]')!.remove();
    expect(extractTrackers(doc, "chase")).toEqual([]);
  });
});

describe("isTrackerPage", () => {
  it.each([
    ["https://global.americanexpress.com/card-benefits/activity?account_key=x", "amex", true],
    ["https://global.americanexpress.com/dashboard", "amex", false],
    ["https://secure.chase.com/web/auth/dashboard#/dashboard/benefits/detail?benefitId=x", "chase", true],
    ["https://secure.chase.com/web/auth/dashboard#/dashboard/benefits/hub", "chase", false],
  ])("%s → %s", (url, issuer, expected) => {
    expect(isTrackerPage(url, issuer)).toBe(expected);
  });
});
