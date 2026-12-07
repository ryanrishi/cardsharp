import { connection } from "next/server";
import { getDb } from "@/db";
import { categories } from "@/db/schema";

export async function GET() {
  await connection();
  getDb().select().from(categories).limit(1).all();
  return Response.json({ ok: true });
}
