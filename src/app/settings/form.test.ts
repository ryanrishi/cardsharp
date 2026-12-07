import { describe, expect, it } from "vitest";
import { cents, num, oneOf, optCents, optDate, optMonth, optPattern, optText, text } from "./form";

const fd = (values: Record<string, string>) => {
  const f = new FormData();
  for (const [k, v] of Object.entries(values)) f.set(k, v);
  return f;
};

describe("settings form parsing", () => {
  it("reads required and optional text", () => {
    expect(text(fd({ name: " Gold " }), "name")).toBe("Gold");
    expect(() => text(fd({ name: " " }), "name")).toThrow("name is required");
    expect(optText(fd({}), "notes")).toBeNull();
  });

  it("reads numbers and dollars as cents", () => {
    expect(num(fd({ m: "4" }), "m")).toBe(4);
    expect(cents(fd({ fee: "795" }), "fee")).toBe(79_500);
    expect(optCents(fd({ cap: "" }), "cap")).toBeNull();
    expect(optCents(fd({ cap: "0.07" }), "cap")).toBe(7);
    expect(() => num(fd({ m: "-1" }), "m")).toThrow();
    expect(() => num(fd({ m: "x" }), "m")).toThrow();
  });

  it("validates months, dates, patterns, and enums", () => {
    expect(optMonth(fd({ month: "6" }), "month")).toBe(6);
    expect(() => optMonth(fd({ month: "13" }), "month")).toThrow();
    expect(optDate(fd({ d: "2027-12-31" }), "d")).toBe("2027-12-31");
    expect(() => optDate(fd({ d: "12/31/2027" }), "d")).toThrow();
    expect(optPattern(fd({ p: "dunkin|resy" }), "p")).toBe("dunkin|resy");
    expect(() => optPattern(fd({ p: "(" }), "p")).toThrow();
    expect(oneOf(fd({ period: "monthly" }), "period", ["monthly", "annual"])).toBe("monthly");
    expect(() => oneOf(fd({ period: "weekly" }), "period", ["monthly", "annual"])).toThrow();
  });
});
