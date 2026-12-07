import OpenAI from "openai";
import { getDb } from "@/db";
import { formatAskContext, SYSTEM_PROMPT } from "@/ai/context";
import { loadAskContext } from "@/ai/load";
import { parseAskRequest } from "@/ai/request";

const DEFAULT_MODEL = "gpt-5.4-mini";

export async function POST(request: Request) {
  if (!process.env.OPENAI_API_KEY) return new Response("OPENAI_API_KEY is not set", { status: 503 });

  const parsed = parseAskRequest(await request.json().catch(() => null));
  if ("error" in parsed) return new Response(parsed.error, { status: 400 });

  const context = await loadAskContext(getDb(), parsed);

  let stream;
  try {
    stream = await new OpenAI().responses.create({
      model: process.env.OPENAI_MODEL || DEFAULT_MODEL,
      instructions: SYSTEM_PROMPT,
      input: `${formatAskContext(context)}\n\nQuestion: ${parsed.question}`,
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
            if (event.type === "response.output_text.delta") {
              controller.enqueue(encoder.encode(event.delta));
            } else if (event.type === "response.failed") {
              throw new Error(event.response.error?.message ?? "the response failed");
            } else if (event.type === "response.incomplete") {
              throw new Error(`the answer was cut off (${event.response.incomplete_details?.reason ?? "unknown reason"})`);
            } else if (event.type === "error") {
              throw new Error(event.message);
            }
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
