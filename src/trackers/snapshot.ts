import { trackerIssuers } from "@/db/schema";

export type TrackerIssuer = (typeof trackerIssuers)[number];
export type TrackerReading = { name: string; usedCents: number; totalCents: number; periodEnd: string | null };
export type TrackerSnapshot = { issuer: TrackerIssuer; trackers: TrackerReading[] };

const MAX_TRACKERS = 100;
const MAX_NAME = 200;

const isCents = (v: unknown): v is number => typeof v === "number" && Number.isInteger(v) && v >= 0;
const isDate = (v: unknown): v is string => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v));

export function parseSnapshot(body: unknown): TrackerSnapshot | { error: string } {
  if (typeof body !== "object" || body === null) return { error: "Request body must be a JSON object" };
  const { issuer, trackers } = body as Record<string, unknown>;

  if (!trackerIssuers.includes(issuer as TrackerIssuer)) return { error: `issuer must be one of: ${trackerIssuers.join(", ")}` };
  if (!Array.isArray(trackers) || trackers.length === 0) return { error: "trackers must be a non-empty array" };
  if (trackers.length > MAX_TRACKERS) return { error: `trackers can have at most ${MAX_TRACKERS} items` };

  const readings: TrackerReading[] = [];
  for (const [i, t] of trackers.entries()) {
    if (typeof t !== "object" || t === null) return { error: `trackers[${i}] must be an object` };
    const { name, usedCents, totalCents, periodEnd } = t as Record<string, unknown>;
    if (typeof name !== "string" || !name.trim() || name.length > MAX_NAME) return { error: `trackers[${i}].name must be a string of 1 to ${MAX_NAME} characters` };
    if (!isCents(totalCents) || totalCents === 0) return { error: `trackers[${i}].totalCents must be a positive integer` };
    if (!isCents(usedCents)) return { error: `trackers[${i}].usedCents must be a non-negative integer` };
    if (periodEnd != null && !isDate(periodEnd)) return { error: `trackers[${i}].periodEnd must be a YYYY-MM-DD date` };
    readings.push({ name: name.trim(), usedCents: Math.min(usedCents, totalCents), totalCents, periodEnd: periodEnd ?? null });
  }

  if (new Set(readings.map((r) => r.name)).size !== readings.length) return { error: "tracker names must be unique" };
  return { issuer: issuer as TrackerIssuer, trackers: readings };
}
