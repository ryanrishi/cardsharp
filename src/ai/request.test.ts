import { describe, expect, it } from "vitest";
import { parseAskRequest } from "./request";

describe("parseAskRequest", () => {
  it("accepts a valid request and converts the amount to cents", () => {
    expect(parseAskRequest({ merchant: " KFC ", amount: 40, category: "auto", question: " Which card? " })).toEqual({
      merchant: "KFC",
      amountCents: 4_000,
      category: "auto",
      question: "Which card?",
    });
  });

  it("defaults the amount and merchant", () => {
    expect(parseAskRequest({ question: "Which card?" })).toMatchObject({ merchant: "", amountCents: 10_000 });
  });

  it("rejects bodies and fields of the wrong type", () => {
    expect(parseAskRequest(null)).toEqual({ error: "Request body must be a JSON object" });
    expect(parseAskRequest({ question: 5 })).toEqual({ error: "question is required" });
    expect(parseAskRequest({ question: "x", merchant: 5 })).toEqual({ error: "merchant must be a string" });
    expect(parseAskRequest({ question: "x", amount: "40" })).toEqual({ error: "amount must be a positive number" });
    expect(parseAskRequest({ question: "x", amount: -1 })).toEqual({ error: "amount must be a positive number" });
  });
});
