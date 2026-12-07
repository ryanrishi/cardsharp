import { ne } from "drizzle-orm";
import type { Db } from "@/db";
import { plaidItems } from "@/db/schema";
import { localToday } from "@/lib/dates";
import { loadAudit, loadCreditStatuses } from "@/rewards/load";
import { formatDigest } from "./digest";
import { sendPushover } from "./pushover";

const DAY_MS = 86_400_000;
const EXPIRING_DAYS = 14;

/** The scheduled digest skips an empty week; `always` sends "Nothing to report" instead. */
export async function sendWeeklyDigest(db: Db, { always = false } = {}): Promise<boolean> {
  const today = localToday();
  const weekAgo = new Date(Date.parse(today) - 7 * DAY_MS).toISOString().slice(0, 10);
  const tomorrow = new Date(Date.parse(today) + DAY_MS).toISOString().slice(0, 10);

  const [{ audited, transactionsById }, credits] = await Promise.all([loadAudit(db, weekAgo, tomorrow), loadCreditStatuses(db, today)]);

  const message = formatDigest({
    misses: audited
      .filter((r) => r.date >= weekAgo)
      .map((r) => {
        const t = transactionsById.get(r.id)!;
        return { ...r, merchant: t.merchantName ?? t.name };
      }),
    expiringCredits: credits
      .filter((c) => c.status.remainingCents > 0 && c.status.daysLeft <= EXPIRING_DAYS)
      .map((c) => ({ name: c.credit.name, cardName: c.card.name, remainingCents: c.status.remainingCents, daysLeft: c.status.daysLeft })),
    itemErrors: db.select().from(plaidItems).where(ne(plaidItems.status, "ok")).all(),
  });
  if (!message && !always) return false;

  await sendPushover({ title: "cardsharp weekly", message: message ?? "Nothing to report this week.", url: process.env.APP_BASE_URL, urlTitle: "Open cardsharp" });
  return true;
}
