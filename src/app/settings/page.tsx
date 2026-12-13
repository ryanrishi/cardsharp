import { Suspense } from "react";
import { connection } from "next/server";
import { asc } from "drizzle-orm";
import { getDb } from "@/db";
import { categories, creditDetections, creditPeriods, issuerTrackers } from "@/db/schema";
import { dollars } from "@/lib/format";
import { issuerMatches } from "@/trackers/match";
import { cn } from "@/lib/utils";
import { ActionForm } from "@/components/action-form";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import * as actions from "./actions";

const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const periodLabels: Record<(typeof creditPeriods)[number], string> = {
  monthly: "Monthly",
  semiannual: "Every 6 months",
  annual: "Calendar year",
  cardmember_year: "Cardmember year",
};
const detectionLabels: Record<(typeof creditDetections)[number], string> = {
  statement_credit: "Auto (statement credit)",
  merchant_spend: "Auto (purchase at merchant)",
  manual: "Manual",
};

const fieldClass = "h-8 rounded-lg border bg-transparent px-2 text-sm";

function Field({ label, className, ...props }: React.ComponentProps<"input"> & { label: string }) {
  return (
    <label className={cn("flex flex-col gap-0.5 text-xs text-muted-foreground", className)}>
      {label}
      <input className={cn(fieldClass, "text-foreground")} {...props} />
    </label>
  );
}

function Select({ label, options, className, ...props }: React.ComponentProps<"select"> & { label: string; options: [string | number, string][] }) {
  return (
    <label className={cn("flex flex-col gap-0.5 text-xs text-muted-foreground", className)}>
      {label}
      <select className={cn(fieldClass, "text-foreground")} {...props}>
        {options.map(([value, text]) => (
          <option key={value} value={value}>
            {text}
          </option>
        ))}
      </select>
    </label>
  );
}

function Row({ children }: { children: React.ReactNode }) {
  return <div className="flex flex-wrap items-end gap-2">{children}</div>;
}

function Save({ children = "Save" }: { children?: React.ReactNode }) {
  return (
    <Button type="submit" size="sm" variant="outline">
      {children}
    </Button>
  );
}

function Delete({ action }: { action: (fd: FormData) => Promise<string | null> }) {
  return (
    <ActionForm action={action}>
      <Button type="submit" size="sm" variant="ghost" className="text-destructive">
        Delete
      </Button>
    </ActionForm>
  );
}

const money = (c: number | null) => (c == null ? "" : String(c / 100));

async function Settings() {
  await connection();
  const db = getDb();
  const [programs, cards, allCategories, overrides, trackers] = await Promise.all([
    db.query.programs.findMany({ with: { redemptions: true }, orderBy: (p, { asc }) => asc(p.name) }),
    db.query.cards.findMany({ with: { earnRules: true, credits: true }, orderBy: (c, { asc }) => asc(c.name) }),
    db.select().from(categories).orderBy(asc(categories.label)).all(),
    db.query.merchantOverrides.findMany({ orderBy: (o, { asc }) => asc(o.merchantKey) }),
    db.select().from(issuerTrackers).orderBy(asc(issuerTrackers.issuer), asc(issuerTrackers.name)).all(),
  ]);

  const programOptions: [number, string][] = programs.map((p) => [p.id, p.name]);
  const categoryOptions: [string, string][] = allCategories.map((c) => [c.id, c.label]);
  const monthOptions: [string, string][] = [["", "Not set"], ...months.map((m, i): [string, string] => [String(i + 1), m])];
  const periodOptions = Object.entries(periodLabels);
  const detectionOptions = Object.entries(detectionLabels);

  return (
    <div className="flex flex-col gap-10">
      <section className="flex flex-col gap-4">
        <div>
          <h2 className="text-lg font-semibold">Point values</h2>
          <p className="text-sm text-muted-foreground">
            Cents per point for each way you redeem. The default method of each program is used to compare cards (midpoint of low and high).
          </p>
        </div>
        {programs.map((program) => (
          <div key={program.id} className="flex flex-col gap-2 rounded-lg border p-4">
            <h3 className="font-medium">{program.name}</h3>
            {program.redemptions.map((r) => (
              <div key={`${r.id}-${r.lowCentsPerPoint}-${r.highCentsPerPoint}-${r.name}`} className="flex flex-wrap items-end gap-2">
                <ActionForm action={actions.updateRedemption.bind(null, r.id)}>
                  <Row>
                    <Field label="Method" name="name" defaultValue={r.name} className="w-56" />
                    <Field label="Low ¢/pt" name="low" type="number" step="any" min="0" defaultValue={r.lowCentsPerPoint} className="w-20" />
                    <Field label="High ¢/pt" name="high" type="number" step="any" min="0" defaultValue={r.highCentsPerPoint} className="w-20" />
                    <Save />
                  </Row>
                </ActionForm>
                {r.isDefault ? (
                  <Badge variant="secondary" className="mb-1.5">
                    Default
                  </Badge>
                ) : (
                  <ActionForm action={actions.setDefaultRedemption.bind(null, r.id)}>
                    <Save>Make default</Save>
                  </ActionForm>
                )}
                <Delete action={actions.deleteRedemption.bind(null, r.id)} />
              </div>
            ))}
            <ActionForm key={program.redemptions.length} action={actions.addRedemption.bind(null, program.id)}>
              <Row>
                <Field label="New method" name="name" placeholder="e.g. Hyatt transfer" className="w-56" />
                <Field label="Low ¢/pt" name="low" type="number" step="any" min="0" className="w-20" />
                <Field label="High ¢/pt" name="high" type="number" step="any" min="0" className="w-20" />
                <Save>Add</Save>
              </Row>
            </ActionForm>
          </div>
        ))}
        <ActionForm key={programs.length} action={actions.addProgram}>
          <Row>
            <Field label="New rewards program" name="name" placeholder="e.g. Citi ThankYou" className="w-56" />
            <Save>Add program</Save>
          </Row>
        </ActionForm>
      </section>

      <section className="flex flex-col gap-4">
        <h2 className="text-lg font-semibold">Cards</h2>
        {cards.map((card) => (
          <details key={card.id} className="rounded-lg border p-4">
            <summary className="cursor-pointer font-medium">
              {card.name}
              {!card.active && <span className="text-muted-foreground"> (inactive)</span>}
            </summary>
            <div className="mt-4 flex flex-col gap-6">
              <ActionForm
                key={[card.name, card.issuer, card.programId, card.annualFeeCents, card.baseMultiplier, card.anniversaryMonth, card.active].join("|")}
                action={actions.updateCard.bind(null, card.id)}
              >
                <Row>
                  <Field label="Name" name="name" defaultValue={card.name} className="w-56" />
                  <Field label="Issuer" name="issuer" defaultValue={card.issuer} className="w-36" />
                  <Select label="Program" name="programId" defaultValue={card.programId} options={programOptions} />
                  <Field label="Annual fee ($)" name="annualFee" type="number" step="any" min="0" defaultValue={money(card.annualFeeCents)} className="w-24" />
                  <Field label="Base x" name="baseMultiplier" type="number" step="any" min="0" defaultValue={card.baseMultiplier} className="w-16" />
                  <Select label="Anniversary month" name="anniversaryMonth" defaultValue={card.anniversaryMonth ?? ""} options={monthOptions} />
                  <label className="mb-1.5 flex items-center gap-1 text-sm">
                    <input type="checkbox" name="active" defaultChecked={card.active} /> Active
                  </label>
                  <Save />
                </Row>
              </ActionForm>

              <div className="flex flex-col gap-2">
                <h3 className="text-sm font-medium">Earn rules</h3>
                {card.earnRules.map((r) => (
                  <div key={`${r.id}-${JSON.stringify(r)}`} className="flex flex-wrap items-end gap-2">
                    <ActionForm action={actions.updateRule.bind(null, r.id)}>
                      <Row>
                        <Select label="Category" name="categoryId" defaultValue={r.categoryId} options={categoryOptions} />
                        <Field label="Multiplier" name="multiplier" type="number" step="any" min="0" defaultValue={r.multiplier} className="w-20" />
                        <Field label="Annual cap ($)" name="annualCap" type="number" step="any" min="0" defaultValue={money(r.annualCapCents)} className="w-28" />
                        <Field label="After cap x" name="multiplierAfterCap" type="number" step="any" min="0" defaultValue={r.multiplierAfterCap ?? ""} className="w-20" />
                        <Field label="Notes" name="notes" defaultValue={r.notes ?? ""} className="w-64" />
                        <Save />
                      </Row>
                    </ActionForm>
                    <Delete action={actions.deleteRule.bind(null, r.id)} />
                  </div>
                ))}
                <ActionForm key={card.earnRules.length} action={actions.addRule.bind(null, card.id)}>
                  <Row>
                    <Select label="New rule category" name="categoryId" options={categoryOptions} />
                    <Field label="Multiplier" name="multiplier" type="number" step="any" min="0" className="w-20" />
                    <Field label="Annual cap ($)" name="annualCap" type="number" step="any" min="0" className="w-28" />
                    <Field label="After cap x" name="multiplierAfterCap" type="number" step="any" min="0" className="w-20" />
                    <Field label="Notes" name="notes" className="w-64" />
                    <Save>Add</Save>
                  </Row>
                </ActionForm>
              </div>

              <div className="flex flex-col gap-2">
                <h3 className="text-sm font-medium">Credits</h3>
                {card.credits.map((c) => (
                  <div key={`${c.id}-${JSON.stringify(c)}`} className="flex flex-wrap items-end gap-2">
                    <ActionForm action={actions.updateCredit.bind(null, c.id)}>
                      <Row>
                        <Field label="Name" name="name" defaultValue={c.name} className="w-48" />
                        <Field label="Amount ($)" name="amount" type="number" step="any" min="0" defaultValue={money(c.amountCents)} className="w-20" />
                        <Select label="Period" name="period" defaultValue={c.period} options={periodOptions} />
                        <Select label="Detection" name="detection" defaultValue={c.detection} options={detectionOptions} />
                        <Field label="Pattern" name="matchPattern" defaultValue={c.matchPattern ?? ""} className="w-44" />
                        <Field label="Ends on" name="endsOn" type="date" defaultValue={c.endsOn ?? ""} />
                        <Field label="Notes" name="notes" defaultValue={c.notes ?? ""} className="w-64" />
                        <Save />
                      </Row>
                    </ActionForm>
                    <Delete action={actions.deleteCredit.bind(null, c.id)} />
                  </div>
                ))}
                <ActionForm key={card.credits.length} action={actions.addCredit.bind(null, card.id)}>
                  <Row>
                    <Field label="New credit" name="name" className="w-48" />
                    <Field label="Amount ($)" name="amount" type="number" step="any" min="0" className="w-20" />
                    <Select label="Period" name="period" options={periodOptions} />
                    <Select label="Detection" name="detection" defaultValue="manual" options={detectionOptions} />
                    <Field label="Pattern" name="matchPattern" className="w-44" />
                    <Field label="Ends on" name="endsOn" type="date" />
                    <Field label="Notes" name="notes" className="w-64" />
                    <Save>Add</Save>
                  </Row>
                </ActionForm>
              </div>
            </div>
          </details>
        ))}
        <details className="rounded-lg border p-4">
          <summary className="cursor-pointer font-medium">Add a card</summary>
          <ActionForm key={cards.length} action={actions.addCard} className="mt-4">
            <Row>
              <Field label="Name" name="name" className="w-56" />
              <Field label="Issuer" name="issuer" className="w-36" />
              <Select label="Program" name="programId" options={programOptions} />
              <Field label="Annual fee ($)" name="annualFee" type="number" step="any" min="0" className="w-24" />
              <Field label="Base x" name="baseMultiplier" type="number" step="any" min="0" defaultValue="1" className="w-16" />
              <Select label="Anniversary month" name="anniversaryMonth" defaultValue="" options={monthOptions} />
              <Save>Add card</Save>
            </Row>
          </ActionForm>
        </details>
      </section>

      <section className="flex flex-col gap-2">
        <h2 className="text-lg font-semibold">Issuer trackers</h2>
        <p className="text-sm text-muted-foreground">
          Read by the cardsharp browser extension from the Amex and Chase benefit pages. Link each to a credit to show it on the Credits page.
        </p>
        {trackers.length === 0 && <p className="text-sm text-muted-foreground">None yet.</p>}
        {trackers.map((t) => {
          const creditOptions: [string | number, string][] = [
            ["", "Not linked"],
            ...cards.filter((c) => issuerMatches(t.issuer, c.issuer)).flatMap((c) => c.credits.map((cr): [number, string] => [cr.id, `${c.name}: ${cr.name}`])),
          ];
          return (
            <div key={`${t.id}-${t.creditId}`} className="flex flex-wrap items-end gap-2">
              <ActionForm action={actions.setTrackerCredit.bind(null, t.id)}>
                <Row>
                  <span className="w-72 pb-1.5 text-sm">
                    {t.name} <span className="text-muted-foreground">({dollars(t.usedCents)} / {dollars(t.totalCents)})</span>
                  </span>
                  <Select label="Credit" name="creditId" options={creditOptions} defaultValue={t.creditId ?? ""} className="w-80" />
                  <Save />
                </Row>
              </ActionForm>
              <Delete action={actions.deleteTracker.bind(null, t.id)} />
            </div>
          );
        })}
      </section>

      <section className="flex flex-col gap-2">
        <h2 className="text-lg font-semibold">Weekly digest</h2>
        <p className="text-sm text-muted-foreground">
          Sent through Pushover on Sundays at 9:00: missed value in the last 7 days, credits that expire in 14 days or less, and banks to reconnect.
        </p>
        <ActionForm action={actions.sendDigestNow} successMessage="Sent." className="items-start">
          <Save>Send digest now</Save>
        </ActionForm>
      </section>

      <section className="flex flex-col gap-2">
        <h2 className="text-lg font-semibold">Merchant categories</h2>
        <p className="text-sm text-muted-foreground">Set from the Transactions page with &quot;All from merchant&quot;.</p>
        {overrides.length === 0 && <p className="text-sm text-muted-foreground">None yet.</p>}
        <ul className="flex flex-col gap-1">
          {overrides.map((o) => (
            <li key={o.merchantKey} className="flex items-center gap-2 text-sm">
              <span>
                {o.merchantKey} → {allCategories.find((c) => c.id === o.categoryId)?.label}
              </span>
              <Delete action={actions.deleteMerchantOverride.bind(null, o.merchantKey)} />
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

export default function SettingsPage() {
  return (
    <main className="mx-auto flex w-full max-w-5xl flex-col gap-6 p-4 sm:p-8">
      <h1 className="text-2xl font-bold">Settings</h1>
      <Suspense fallback={<p>Loading…</p>}>
        <Settings />
      </Suspense>
    </main>
  );
}
