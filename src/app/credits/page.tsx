import { Suspense } from "react";
import { connection } from "next/server";
import { getDb } from "@/db";
import { localToday } from "@/lib/dates";
import { dollars } from "@/lib/format";
import { loadCreditStatuses } from "@/rewards/load";
import { CreditUsedToggle } from "@/components/credit-used-toggle";

const periodLabel = {
  monthly: "Monthly",
  semiannual: "Every 6 months",
  annual: "Calendar year",
  cardmember_year: "Cardmember year",
} as const;

async function CreditList() {
  await connection();
  const today = localToday();
  const rows = (await loadCreditStatuses(getDb(), today)).sort(
    (a, b) => Number(a.status.remainingCents === 0) - Number(b.status.remainingCents === 0) || a.status.daysLeft - b.status.daysLeft,
  );

  const unused = rows.reduce((sum, r) => sum + r.status.remainingCents, 0);
  const expiringSoon = rows.filter((r) => r.status.daysLeft <= 14).reduce((sum, r) => sum + r.status.remainingCents, 0);

  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm">
        Unused this period: <strong>{dollars(unused)}</strong> · Expiring in 14 days or less: <strong>{dollars(expiringSoon)}</strong>
      </p>
      <ul className="flex flex-col divide-y rounded-lg border">
        {rows.map(({ card, credit, status, manualCents, needsAnniversaryMonth }) => {
          const done = status.remainingCents === 0;
          return (
            <li key={credit.id} className="flex flex-col gap-2 p-4">
              <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                <span className="font-medium">{credit.name}</span>
                <span className="text-sm text-muted-foreground">{card.name}</span>
                <span className="ml-auto text-sm">
                  {dollars(status.usedCents)} / {dollars(credit.amountCents)}
                </span>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
                <div
                  className={done ? "h-full bg-emerald-600" : "h-full bg-primary"}
                  style={{ width: `${(status.usedCents / credit.amountCents) * 100}%` }}
                />
              </div>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
                <span className={!done && status.daysLeft <= 14 ? "font-medium text-destructive" : undefined}>
                  {periodLabel[credit.period]} · {status.daysLeft} days left (resets {status.end})
                </span>
                {credit.detection === "merchant_spend" && <span>Auto: {status.matches.length} matching purchases</span>}
                {credit.notes && <span>{credit.notes}</span>}
                {credit.endsOn && <span>Benefit ends {credit.endsOn}</span>}
                {needsAnniversaryMonth && <span className="text-destructive">Set the card&apos;s anniversary month for the correct reset date</span>}
                <span className="ml-auto">
                  <CreditUsedToggle creditId={credit.id} periodStart={status.start} marked={manualCents > 0} />
                </span>
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

export default function CreditsPage() {
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-col gap-6 p-4 sm:p-8">
      <h1 className="text-2xl font-bold">Credits</h1>
      <Suspense fallback={<p>Loading…</p>}>
        <CreditList />
      </Suspense>
    </main>
  );
}
