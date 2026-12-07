import Link from "next/link";
import { Suspense } from "react";
import { and, asc, gte, lt } from "drizzle-orm";
import { getDb } from "@/db";
import { categories, transactions } from "@/db/schema";
import { audit } from "@/rewards/audit";
import { isPurchase, merchantKey, resolveCategory } from "@/rewards/category";
import { loadRewardCards } from "@/rewards/load";
import { dollars } from "@/lib/format";
import { CategoryPicker } from "@/components/category-picker";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

function shiftMonth(month: string, delta: number): string {
  const [y, m] = month.split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 1 + delta, 1));
  return d.toISOString().slice(0, 7);
}

function currentMonth(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
}

async function Audit({ searchParams }: { searchParams: Promise<{ month?: string }> }) {
  const { month: param } = await searchParams;
  const month = param && /^\d{4}-(0[1-9]|1[0-2])$/.test(param) ? param : currentMonth();
  const nextMonth = shiftMonth(month, 1);

  const db = getDb();
  const [cards, allCategories, merchantOverrides, categoryMap, accounts, rows] = await Promise.all([
    loadRewardCards(db),
    db.select().from(categories).orderBy(asc(categories.label)).all(),
    db.query.merchantOverrides.findMany(),
    db.query.categoryMap.findMany(),
    db.query.plaidAccounts.findMany(),
    db
      .select()
      .from(transactions)
      .where(and(gte(transactions.date, `${month.slice(0, 4)}-01-01`), lt(transactions.date, `${nextMonth}-01`)))
      .orderBy(asc(transactions.date), asc(transactions.id))
      .all(),
  ]);

  const overrides = new Map(merchantOverrides.map((o) => [o.merchantKey, o.categoryId]));
  const map = new Map(categoryMap.map((c) => [c.plaidDetailed, c.categoryId]));
  const cardByAccount = new Map(accounts.map((a) => [a.id, a.cardId]));
  const byId = new Map(rows.map((t) => [t.id, t]));

  const audited = audit(
    rows.flatMap((t) => {
      const cardId = cardByAccount.get(t.accountId);
      return cardId == null || !isPurchase(t) ? [] : [{ id: t.id, date: t.date, amountCents: t.amountCents, cardId, categoryId: resolveCategory(t, overrides, map) }];
    }),
    cards,
  );

  const inMonth = audited.filter((r) => r.date.startsWith(month)).reverse();
  const missedMonth = inMonth.reduce((sum, r) => sum + r.missedCents, 0);
  const missedYear = audited.reduce((sum, r) => sum + r.missedCents, 0);
  const unmapped = accounts.filter((a) => a.cardId == null).length;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-4">
        <Link className="text-sm underline" href={`/transactions?month=${shiftMonth(month, -1)}`}>
          ← {shiftMonth(month, -1)}
        </Link>
        <h2 className="text-lg font-semibold">{month}</h2>
        <Link className="text-sm underline" href={`/transactions?month=${nextMonth}`}>
          {nextMonth} →
        </Link>
      </div>
      <p className="text-sm">
        Missed this month: <strong>{dollars(missedMonth)}</strong> · Missed {month.slice(0, 4)} through this month:{" "}
        <strong>{dollars(missedYear)}</strong>
      </p>
      {unmapped > 0 && (
        <p className="text-sm text-destructive">
          {unmapped} account{unmapped > 1 ? "s are" : " is"} not mapped to a card.{" "}
          <Link className="underline" href="/accounts">
            Map accounts
          </Link>
        </p>
      )}
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Date</TableHead>
            <TableHead>Merchant</TableHead>
            <TableHead className="text-right">Amount</TableHead>
            <TableHead>Card used</TableHead>
            <TableHead>Category</TableHead>
            <TableHead>Best card</TableHead>
            <TableHead className="text-right">Missed</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {inMonth.map((r) => {
            const t = byId.get(r.id)!;
            return (
              <TableRow key={r.id}>
                <TableCell>{r.date}</TableCell>
                <TableCell>
                  {t.merchantName ?? t.name}
                  {t.pending && <span className="text-muted-foreground"> (pending)</span>}
                </TableCell>
                <TableCell className="text-right">{dollars(r.amountCents)}</TableCell>
                <TableCell>{r.used.card.name}</TableCell>
                <TableCell>
                  <CategoryPicker
                    transactionId={r.id}
                    merchantKey={merchantKey(t)}
                    categoryId={r.categoryId}
                    overridden={t.overrideCategoryId != null}
                    categories={allCategories}
                  />
                </TableCell>
                <TableCell>{r.missedCents > 0 ? r.best.card.name : "—"}</TableCell>
                <TableCell className="text-right">{r.missedCents > 0 ? dollars(r.missedCents) : "—"}</TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
      {inMonth.length === 0 && <p className="text-sm text-muted-foreground">No purchases this month.</p>}
    </div>
  );
}

export default function TransactionsPage({ searchParams }: PageProps<"/transactions">) {
  return (
    <main className="mx-auto flex w-full max-w-5xl flex-col gap-6 p-4 sm:p-8">
      <h1 className="text-2xl font-bold">Transactions</h1>
      <Suspense fallback={<p>Loading…</p>}>
        <Audit searchParams={searchParams as Promise<{ month?: string }>} />
      </Suspense>
    </main>
  );
}
