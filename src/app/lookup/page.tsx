import { Suspense } from "react";
import { connection } from "next/server";
import { sql } from "drizzle-orm";
import { getDb } from "@/db";
import { transactions } from "@/db/schema";
import { dollars } from "@/lib/format";
import { loadLookup } from "@/rewards/lookup";
import { AskBox } from "@/components/ask-box";
import { Button } from "@/components/ui/button";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";

type Params = { merchant?: string; category?: string; amount?: string };

async function Lookup({ searchParams }: { searchParams: Promise<Params> }) {
  await connection();
  const params = await searchParams;
  const merchant = params.merchant?.trim() ?? "";
  const amountCents = Math.round((Number(params.amount) > 0 ? Number(params.amount) : 100) * 100);
  const db = getDb();
  const [{ categoryId, categorySource, categoryLabel, allCategories, ranked, capUsage, applicableCredits }, merchants] = await Promise.all([
    loadLookup(db, { merchant, amountCents, category: params.category }),
    db
      .selectDistinct({ name: sql<string>`coalesce(${transactions.merchantName}, ${transactions.name})` })
      .from(transactions)
      .orderBy(sql`1`)
      .all(),
  ]);

  return (
    <div className="flex flex-col gap-6">
      <form className="flex flex-col gap-3 rounded-lg border p-4" action="/lookup">
        <label className="flex flex-col gap-1 text-sm">
          Merchant
          <input
            name="merchant"
            list="merchants"
            defaultValue={merchant}
            placeholder="e.g. Whole Foods"
            className="h-9 rounded-lg border bg-transparent px-2.5 text-base"
          />
          <datalist id="merchants">
            {merchants.map((m) => (
              <option key={m.name} value={m.name} />
            ))}
          </datalist>
        </label>
        <div className="flex flex-wrap gap-3">
          <label className="flex flex-col gap-1 text-sm">
            Category
            <NativeSelect name="category" defaultValue={params.category ?? "auto"}>
              <NativeSelectOption value="auto">From merchant</NativeSelectOption>
              {allCategories.map((c) => (
                <NativeSelectOption key={c.id} value={c.id}>
                  {c.label}
                </NativeSelectOption>
              ))}
            </NativeSelect>
          </label>
          <label className="flex flex-col gap-1 text-sm">
            Amount ($)
            <input
              name="amount"
              type="number"
              min="1"
              step="any"
              inputMode="decimal"
              defaultValue={amountCents / 100}
              className="h-8 w-28 rounded-lg border bg-transparent px-2.5 text-base"
            />
          </label>
        </div>
        <Button type="submit" className="self-start">
          Find the best card
        </Button>
      </form>

      {applicableCredits.length > 0 && (
        <section className="flex flex-col gap-2">
          <h2 className="font-semibold">Unused credits for this merchant</h2>
          <ul className="flex flex-col gap-1 text-sm">
            {applicableCredits.map((c) => (
              <li key={c.credit.id}>
                Use <strong>{c.card.name}</strong>: {dollars(c.status.remainingCents)} left of {c.credit.name} ({c.status.daysLeft} days left)
              </li>
            ))}
          </ul>
        </section>
      )}

      {categoryId && (
        <section className="flex flex-col gap-3">
          <p className="text-sm text-muted-foreground">
            Category: <strong className="text-foreground">{categoryLabel}</strong> ({categorySource})
          </p>
          <ol className="flex flex-col divide-y rounded-lg border">
            {ranked.map((e, i) => {
              const rule = e.card.rules.find((r) => r.categoryId === categoryId);
              const capLeft = rule?.annualCapCents != null ? Math.max(rule.annualCapCents - capUsage(e.card.id, categoryId), 0) : null;
              return (
                <li key={e.card.id} className={`flex flex-col gap-1 p-4 ${i === 0 ? "bg-muted/50" : ""}`}>
                  <div className="flex items-baseline gap-3">
                    <span className="font-medium">
                      {i === 0 && "★ "}
                      {e.card.name}
                    </span>
                    <span className="ml-auto font-medium">{dollars(e.valueCents)}</span>
                  </div>
                  <div className="flex flex-wrap gap-x-3 text-xs text-muted-foreground">
                    <span>
                      {+(e.points / (amountCents / 100)).toFixed(2)}x · {Math.round(e.points).toLocaleString()} pts
                    </span>
                    <span>
                      {dollars(e.lowValueCents)}–{dollars(e.highValueCents)}
                    </span>
                    {capLeft != null && <span>{dollars(capLeft)} left under this year&apos;s cap</span>}
                  </div>
                </li>
              );
            })}
          </ol>
        </section>
      )}

      {(merchant || categoryId) && (
        <AskBox
          key={`${merchant}|${amountCents}|${params.category ?? ""}`}
          merchant={merchant}
          amount={amountCents / 100}
          category={params.category}
        />
      )}
    </div>
  );
}

export default function LookupPage({ searchParams }: PageProps<"/lookup">) {
  return (
    <main className="mx-auto flex w-full max-w-xl flex-col gap-6 p-4 sm:p-8">
      <h1 className="text-2xl font-bold">Which card?</h1>
      <Suspense fallback={<p>Loading…</p>}>
        <Lookup searchParams={searchParams as Promise<Params>} />
      </Suspense>
    </main>
  );
}
