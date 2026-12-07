import OpenAI from "openai";
import { getDb } from "@/db";
import { formatAskContext, SYSTEM_PROMPT } from "@/ai/context";
import { loadAskContext } from "@/ai/load";

const DEFAULT_MODEL = "gpt-5.4-mini";
const MAX_QUESTION = 500;

export async function POST(request: Request) {
  if (!process.env.OPENAI_API_KEY) return new Response("OPENAI_API_KEY is not set", { status: 503 });

  const body = (await request.json()) as { merchant?: string; amount?: number; category?: string; question?: string };
  const question = body.question?.trim().slice(0, MAX_QUESTION);
  const amountCents = Math.round((Number(body.amount) > 0 ? Number(body.amount) : 100) * 100);
  if (!question) return new Response("question is required", { status: 400 });

  const context = await loadAskContext(getDb(), {
    merchant: body.merchant?.trim() ?? "",
    amountCents,
    category: body.category,
  });

  let stream;
  try {
    stream = await new OpenAI().responses.create({
      model: process.env.OPENAI_MODEL || DEFAULT_MODEL,
      instructions: SYSTEM_PROMPT,
      input: `${formatAskContext(context)}\n\nQuestion: ${question}`,
      stream: true,
    });
  } catch (e) {
    return new Response(`OpenAI request failed: ${e instanceof Error ? e.message : String(e)}`, { status: 502 });
  }

  const encoder = new TextEncoder();
  return new Response(
    new ReadableStream({
      async start(controller) {
        try {
          for await (const event of stream) {
            if (event.type === "response.output_text.delta") controller.enqueue(encoder.encode(event.delta));
          }
        } catch (e) {
          controller.enqueue(encoder.encode(`\n\n[Error: ${e instanceof Error ? e.message : String(e)}]`));
        }
        controller.close();
      },
    }),
    { headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" } },
  );
}
