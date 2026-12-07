import { Suspense } from "react";
import { connection } from "next/server";
import { getDb } from "@/db";

function formatCpp(low: number, high: number) {
  return low === high ? `${low}¢/pt` : `${low}–${high}¢/pt`;
}

async function CardList() {
  await connection();
  const db = getDb();
  const cards = await db.query.cards.findMany({
    with: {
      program: { with: { redemptions: true } },
      earnRules: { with: { category: true }, orderBy: (r, { desc }) => desc(r.multiplier) },
      credits: true,
    },
    orderBy: (c, { asc }) => asc(c.name),
  });

  return (
    <div className="flex flex-col gap-8">
      {cards.map((card) => (
        <section key={card.id} className="flex flex-col gap-3">
          <h2 className="text-lg font-semibold">
            {card.name}{" "}
            <span className="text-sm font-normal text-neutral-500">
              {card.program.name} · ${card.annualFeeCents / 100}/yr
            </span>
          </h2>
          <ul className="text-sm">
            {card.program.redemptions.map((r) => (
              <li key={r.id}>
                {r.name}: {formatCpp(r.lowCentsPerPoint, r.highCentsPerPoint)}
                {r.isDefault && <span className="text-neutral-500"> — used for comparisons</span>}
              </li>
            ))}
          </ul>
          <ul className="text-sm">
            {card.earnRules.map((r) => (
              <li key={r.id}>
                {r.multiplier}x {r.category.label}
                {r.annualCapCents != null && ` (up to $${(r.annualCapCents / 100).toLocaleString()}/yr, then ${r.multiplierAfterCap ?? card.baseMultiplier}x)`}
                {r.notes && <span className="text-neutral-500"> — {r.notes}</span>}
              </li>
            ))}
            <li>{card.baseMultiplier}x everything else</li>
          </ul>
          <ul className="text-sm">
            {card.credits.map((c) => (
              <li key={c.id}>
                ${c.amountCents / 100} {c.name} ({c.period.replace("_", " ")})
                {c.endsOn && <span className="text-neutral-500"> — ends {c.endsOn}</span>}
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

export default function Home() {
  return (
    <main className="mx-auto w-full max-w-3xl p-4 sm:p-8">
      <h1 className="mb-6 text-2xl font-bold">cardsharp</h1>
      <Suspense fallback={<p>Loading…</p>}>
        <CardList />
      </Suspense>
    </main>
  );
}
