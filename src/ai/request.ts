const MAX_QUESTION = 500;
const DEFAULT_AMOUNT = 100;

export type AskRequest = { merchant: string; amountCents: number; category?: string; question: string };

export function parseAskRequest(body: unknown): AskRequest | { error: string } {
  if (typeof body !== "object" || body === null) return { error: "Request body must be a JSON object" };
  const { merchant, amount, category, question } = body as Record<string, unknown>;

  if (typeof question !== "string" || !question.trim()) return { error: "question is required" };
  if (merchant !== undefined && typeof merchant !== "string") return { error: "merchant must be a string" };
  if (category !== undefined && typeof category !== "string") return { error: "category must be a string" };
  if (amount !== undefined && (typeof amount !== "number" || !Number.isFinite(amount) || amount <= 0)) {
    return { error: "amount must be a positive number" };
  }

  return {
    merchant: merchant?.trim() ?? "",
    amountCents: Math.round((amount ?? DEFAULT_AMOUNT) * 100),
    category,
    question: question.trim().slice(0, MAX_QUESTION),
  };
}
