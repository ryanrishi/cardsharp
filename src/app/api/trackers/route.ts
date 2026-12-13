import { getDb } from "@/db";
import { parseSnapshot } from "@/trackers/snapshot";
import { saveSnapshot } from "@/trackers/store";

export async function POST(request: Request) {
  const parsed = parseSnapshot(await request.json().catch(() => null));
  if ("error" in parsed) return Response.json({ error: parsed.error }, { status: 400 });
  return Response.json({ saved: saveSnapshot(getDb(), parsed, new Date()) });
}
