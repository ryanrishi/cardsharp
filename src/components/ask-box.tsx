"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";

export function AskBox({ merchant, amount, category }: { merchant: string; amount: number; category?: string }) {
  const [question, setQuestion] = useState(
    `Which card should I use for this purchase from ${merchant || "this merchant"} for $${amount.toFixed(2)}?`,
  );
  const [answer, setAnswer] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function ask() {
    setPending(true);
    setAnswer("");
    setError(null);
    try {
      const res = await fetch("/api/ask", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ merchant, amount, category, question }),
      });
      if (!res.ok || !res.body) {
        setError(await res.text());
        return;
      }
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        setAnswer((a) => a + decoder.decode(value, { stream: true }));
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setPending(false);
    }
  }

  return (
    <section className="flex flex-col gap-2 rounded-lg border p-4">
      <h2 className="font-semibold">Ask AI</h2>
      <textarea
        aria-label="Question for AI"
        value={question}
        onChange={(e) => setQuestion(e.target.value)}
        rows={2}
        maxLength={500}
        className="rounded-lg border bg-transparent p-2 text-base"
      />
      <Button onClick={ask} disabled={pending || !question.trim()} className="self-start">
        {pending ? "Thinking…" : "Ask"}
      </Button>
      {error && <p className="text-sm text-destructive">{error}</p>}
      {answer && <p className="whitespace-pre-wrap text-sm">{answer}</p>}
      <p className="text-xs text-muted-foreground">
        Sends your card rules, credits, this year&apos;s category spend, and past purchases at this merchant to OpenAI.
      </p>
    </section>
  );
}
