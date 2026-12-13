import { eq } from "drizzle-orm";
import type { Db } from "@/db";
import { cards, credits, issuerTrackers } from "@/db/schema";
import { matchCredit } from "./match";
import type { TrackerSnapshot } from "./snapshot";

export function saveSnapshot(db: Db, snapshot: TrackerSnapshot, seenAt: Date) {
  const candidates = db
    .select({ id: credits.id, name: credits.name, amountCents: credits.amountCents, cardIssuer: cards.issuer })
    .from(credits)
    .innerJoin(cards, eq(credits.cardId, cards.id))
    .all();
  const creditNames = new Map(candidates.map((c) => [c.id, c.name]));

  return db.transaction((tx) =>
    snapshot.trackers.map((t) => {
      const row = tx
        .insert(issuerTrackers)
        .values({ ...t, issuer: snapshot.issuer, seenAt: seenAt.toISOString(), creditId: matchCredit(snapshot.issuer, t, candidates) })
        .onConflictDoUpdate({
          target: [issuerTrackers.issuer, issuerTrackers.name],
          set: { usedCents: t.usedCents, totalCents: t.totalCents, periodEnd: t.periodEnd, seenAt: seenAt.toISOString() },
        })
        .returning({ creditId: issuerTrackers.creditId })
        .get();
      return { name: t.name, credit: row.creditId == null ? null : (creditNames.get(row.creditId) ?? null) };
    }),
  );
}
