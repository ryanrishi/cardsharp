import { Suspense } from "react";
import { connection } from "next/server";
import { getDb } from "@/db";
import { syncNow } from "@/plaid/actions";
import { AccountCardSelect } from "@/components/account-card-select";
import { PlaidLinkButton } from "@/components/plaid-link-button";
import { ServerActionButton } from "@/components/server-action-button";
import { Badge } from "@/components/ui/badge";

const statusLabel = { ok: "Connected", login_required: "Sign-in needed", error: "Error" } as const;

async function Items() {
  await connection();
  const db = getDb();
  const [items, cards] = await Promise.all([
    db.query.plaidItems.findMany({ with: { accounts: true }, orderBy: (i, { asc }) => asc(i.institutionName) }),
    db.query.cards.findMany({ columns: { id: true, name: true }, orderBy: (c, { asc }) => asc(c.name) }),
  ]);

  if (items.length === 0) return <p className="text-sm text-muted-foreground">No banks linked yet.</p>;

  return (
    <div className="flex flex-col gap-6">
      {items.map((item) => (
        <section key={item.id} className="flex flex-col gap-3 rounded-lg border p-4">
          <div className="flex flex-wrap items-center gap-3">
            <h2 className="font-semibold">{item.institutionName}</h2>
            <Badge variant={item.status === "ok" ? "secondary" : "destructive"}>{statusLabel[item.status]}</Badge>
            <span className="text-xs text-muted-foreground">
              {item.lastSyncedAt ? `Synced ${new Date(item.lastSyncedAt).toLocaleString()}` : "Not synced yet"}
            </span>
            <div className="ml-auto">
              <PlaidLinkButton itemId={item.id}>Reconnect</PlaidLinkButton>
            </div>
          </div>
          {item.lastError && item.status !== "ok" && <p className="text-xs text-destructive">{item.lastError}</p>}
          <ul className="flex flex-col gap-2">
            {item.accounts.map((a) => (
              <li key={a.id} className="flex flex-wrap items-center justify-between gap-2 text-sm">
                <span>
                  {a.name} {a.mask && <span className="text-muted-foreground">••{a.mask}</span>}
                </span>
                <AccountCardSelect accountId={a.id} cardId={a.cardId} cards={cards} />
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

export default function AccountsPage() {
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-col gap-6 p-4 sm:p-8">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-2xl font-bold">Accounts</h1>
        <div className="ml-auto flex gap-2">
          <ServerActionButton action={syncNow}>Sync now</ServerActionButton>
          <PlaidLinkButton>Link a bank</PlaidLinkButton>
        </div>
      </div>
      <p className="text-sm text-muted-foreground">
        Each new bank link uses one of the 10 Plaid Trial slots, and removing a link does not give the slot back. To fix
        or update a bank that is already here, use Reconnect.
      </p>
      <Suspense fallback={<p>Loading…</p>}>
        <Items />
      </Suspense>
    </main>
  );
}
