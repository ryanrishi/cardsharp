import { Suspense } from "react";
import { connection } from "next/server";
import { getDb } from "@/db";
import { localToday } from "@/lib/dates";
import { dollars } from "@/lib/format";
import { cn } from "@/lib/utils";
import { loadCreditOverview, loadCreditStatuses } from "@/rewards/load";
import type { CreditPeriod } from "@/rewards/credits";
import { clearTransactionLabel } from "./actions";
import { CreditUsedToggle } from "@/components/credit-used-toggle";
import { ServerActionButton } from "@/components/server-action-button";
import { TransactionLabelForm } from "@/components/transaction-label-form";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { issuerTrackers } from "@/db/schema";
import { preferIssuer, type StoredTracker } from "@/trackers/view";

const issuerLabel: Record<string, string> = { amex: "Amex", chase: "Chase" };
const shortDate = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });

const periodLabel = {
  monthly: "Monthly",
  semiannual: "Every 6 months",
  annual: "Calendar year",
  cardmember_year: "Cardmember year",
} as const;

async function CreditList() {
  await connection();
  const today = localToday();
  const db = getDb();
  const trackers = new Map<number, StoredTracker>();
  for (const t of db.select().from(issuerTrackers).all()) {
    if (t.creditId != null && (trackers.get(t.creditId)?.seenAt ?? "") < t.seenAt) trackers.set(t.creditId, t);
  }

  const rows = (await loadCreditStatuses(db, today))
    .map((row) => {
      const tracker = trackers.get(row.credit.id);
      const issuerWins = tracker != null && preferIssuer(tracker, today, row.status.start, row.status.matches.map((m) => m.date));
      const usedCents = issuerWins ? Math.min(tracker.usedCents, row.credit.amountCents) : row.status.usedCents;
      return { ...row, tracker, issuerWins, usedCents, remainingCents: row.credit.amountCents - usedCents };
    })
    .sort((a, b) => Number(a.remainingCents === 0) - Number(b.remainingCents === 0) || a.status.daysLeft - b.status.daysLeft);

  const unused = rows.reduce((sum, r) => sum + r.remainingCents, 0);
  const expiringSoon = rows.filter((r) => r.status.daysLeft <= 14).reduce((sum, r) => sum + r.remainingCents, 0);

  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm">
        Unused this period: <strong>{dollars(unused)}</strong> · Expiring in 14 days or less: <strong>{dollars(expiringSoon)}</strong>
      </p>
      <ul className="flex flex-col divide-y rounded-lg border">
        {rows.map(({ card, credit, status, manualCents, needsAnniversaryMonth, tracker, issuerWins, usedCents, remainingCents }) => {
          const done = remainingCents === 0;
          return (
            <li key={credit.id} className="flex flex-col gap-2 p-4">
              <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                <span className="font-medium">{credit.name}</span>
                <span className="text-sm text-muted-foreground">{card.name}</span>
                <span className="ml-auto text-sm">
                  {dollars(usedCents)} / {dollars(credit.amountCents)}
                </span>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
                <div
                  className={done ? "h-full bg-emerald-600" : "h-full bg-primary"}
                  style={{ width: `${(usedCents / credit.amountCents) * 100}%` }}
                />
              </div>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
                <span className={!done && status.daysLeft <= 14 ? "font-medium text-destructive" : undefined}>
                  {periodLabel[credit.period]} · {status.daysLeft} days left (resets {status.end})
                </span>
                {credit.detection === "statement_credit" && <span>Auto: {status.matches.length} statement credit{status.matches.length === 1 ? "" : "s"}</span>}
                {credit.detection === "merchant_spend" && <span>Auto: {status.matches.length} matching purchases</span>}
                {tracker && (
                  <span className={issuerWins ? "font-medium text-foreground" : undefined}>
                    {issuerLabel[tracker.issuer]} tracker: {dollars(tracker.usedCents)} / {dollars(tracker.totalCents)} · read {shortDate.format(new Date(tracker.seenAt))} · app: {dollars(status.usedCents)}
                    {!issuerWins && " (tracker is from an earlier period or not after the last matched transaction)"}
                  </span>
                )}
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

const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function periodName(period: CreditPeriod, start: string): string {
  const year = Number(start.slice(0, 4));
  const month = Number(start.slice(5, 7));
  switch (period) {
    case "monthly":
      return `${months[month - 1]} ${year}`;
    case "semiannual":
      return `${month === 1 ? "Jan–Jun" : "Jul–Dec"} ${year}`;
    case "annual":
      return String(year);
    case "cardmember_year":
      return `${months[month - 1]} ${year}–${year + 1}`;
  }
}

const labelName = { offer: "Offer savings", ignore: "Ignored" } as const;

async function Overview() {
  await connection();
  const today = localToday();
  const cards = await loadCreditOverview(getDb(), today);
  const creditNames = new Map(cards.flatMap((c) => c.card.credits.map((credit) => [credit.id, credit.name])));
  const inboxRows = cards
    .flatMap(({ card, inbox }) => inbox.map((t) => ({ card, t })))
    .sort((a, b) => b.t.date.localeCompare(a.t.date));
  const labeled = cards
    .flatMap(({ card, labeled }) => labeled.map((t) => ({ card, t })))
    .sort((a, b) => b.t.date.localeCompare(a.t.date));

  return (
    <>
      <section className="flex flex-col gap-3">
        <h2 className="text-lg font-semibold">Inbox</h2>
        <p className="text-sm text-muted-foreground">
          Credits on your statements that match no known credit and do not look like a refund. Label each one once.
        </p>
        {inboxRows.length === 0 ? (
          <p className="text-sm">Nothing to label.</p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Date</TableHead>
                <TableHead>Card</TableHead>
                <TableHead>Description</TableHead>
                <TableHead className="text-right">Amount</TableHead>
                <TableHead />
              </TableRow>
            </TableHeader>
            <TableBody>
              {inboxRows.map(({ card, t }) => (
                <TableRow key={t.id}>
                  <TableCell>{t.date}</TableCell>
                  <TableCell>{card.name}</TableCell>
                  <TableCell>{t.name}</TableCell>
                  <TableCell className="text-right">{dollars(-t.amountCents)}</TableCell>
                  <TableCell>
                    <TransactionLabelForm transactionId={t.id} credits={card.credits.map(({ id, name }) => ({ id, name }))} />
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
        {labeled.length > 0 && (
          <details className="text-sm">
            <summary className="cursor-pointer text-muted-foreground">Labeled ({labeled.length})</summary>
            <ul className="mt-2 flex flex-col divide-y rounded-lg border">
              {labeled.map(({ card, t }) => (
                <li key={t.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 p-2">
                  <span>{t.date}</span>
                  <span className="text-muted-foreground">{card.name}</span>
                  <span>{t.name}</span>
                  <span>{dollars(-t.amountCents)}</span>
                  <span className="text-muted-foreground">
                    → {t.label!.kind === "credit" ? creditNames.get(t.label!.creditId!) : labelName[t.label!.kind]}
                  </span>
                  <span className="ml-auto">
                    <ServerActionButton action={clearTransactionLabel.bind(null, t.id)}>Undo</ServerActionButton>
                  </span>
                </li>
              ))}
            </ul>
          </details>
        )}
      </section>

      <section className="flex flex-col gap-4">
        <h2 className="text-lg font-semibold">History</h2>
        {cards.map(({ card, credits, years, dataSince }) => (
          <div key={card.id} className="flex flex-col gap-3">
            <h3 className="font-medium">{card.name}</h3>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Cardmember year</TableHead>
                  <TableHead className="text-right">Credits used</TableHead>
                  <TableHead className="text-right">Annual fee</TableHead>
                  <TableHead className="text-right">Net</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {years.map((y) => (
                  <TableRow key={y.start}>
                    <TableCell>
                      {periodName("cardmember_year", y.start)}
                      {y.end > today && <span className="text-muted-foreground"> (so far)</span>}
                      {(dataSince == null || dataSince > y.start) && <span className="text-muted-foreground"> (partial data)</span>}
                    </TableCell>
                    <TableCell className="text-right">{dollars(y.capturedCents)}</TableCell>
                    <TableCell className="text-right">{dollars(card.annualFeeCents)}</TableCell>
                    <TableCell className="text-right">{dollars(y.capturedCents - card.annualFeeCents)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
            <ul className="flex flex-col divide-y rounded-lg border">
              {credits.map(({ credit, history }) => (
                <li key={credit.id} className="flex flex-col gap-2 p-3">
                  <div className="flex flex-wrap items-baseline gap-x-3 text-sm">
                    <span className="font-medium">{credit.name}</span>
                    <span className="ml-auto">
                      {dollars(history.reduce((sum, p) => sum + p.usedCents, 0))} / {dollars(history.reduce((sum, p) => sum + p.amountCents, 0))}
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-1">
                    {history.map((p) => (
                      <span
                        key={p.start}
                        title={`${dollars(p.usedCents)} of ${dollars(p.amountCents)}`}
                        className={cn(
                          "rounded px-1.5 py-0.5 text-xs",
                          p.usedCents >= p.amountCents
                            ? "bg-emerald-600 text-white"
                            : p.usedCents > 0
                              ? "bg-amber-200 text-amber-950"
                              : "bg-muted text-muted-foreground",
                        )}
                      >
                        {periodName(credit.period, p.start)} · {dollars(p.usedCents)}
                      </span>
                    ))}
                  </div>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="text-lg font-semibold">Offers</h2>
        <p className="text-sm text-muted-foreground">
          Chase Offers (&ldquo;Offer:&rdquo; on the statement) and credits you labeled as offer savings. They do not count toward card credits.
        </p>
        {cards.every((c) => c.offers.length === 0) ? (
          <p className="text-sm">No offer savings yet.</p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Card</TableHead>
                <TableHead>Year</TableHead>
                <TableHead className="text-right">Offers</TableHead>
                <TableHead className="text-right">Saved</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {cards.flatMap(({ card, offers }) =>
                offers.map((o) => (
                  <TableRow key={`${card.id}-${o.year}`}>
                    <TableCell>{card.name}</TableCell>
                    <TableCell>{o.year}</TableCell>
                    <TableCell className="text-right">{o.count}</TableCell>
                    <TableCell className="text-right">{dollars(o.savedCents)}</TableCell>
                  </TableRow>
                )),
              )}
            </TableBody>
          </Table>
        )}
      </section>
    </>
  );
}

export default function CreditsPage() {
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-col gap-6 p-4 sm:p-8">
      <h1 className="text-2xl font-bold">Credits</h1>
      <Suspense fallback={<p>Loading…</p>}>
        <CreditList />
      </Suspense>
      <Suspense fallback={null}>
        <Overview />
      </Suspense>
    </main>
  );
}
