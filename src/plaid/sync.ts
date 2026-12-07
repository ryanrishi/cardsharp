import { eq } from "drizzle-orm";
import { PlaidError, type Plaid, type PlaidClient } from "plaid";
import type { Db } from "@/db";
import { plaidAccounts, plaidItems, transactions } from "@/db/schema";
import { decrypt } from "@/lib/crypto";
import { sendPushover } from "@/notify/pushover";

export function plaidErrorCode(e: unknown): string | undefined {
  if (!(e instanceof PlaidError)) return undefined;
  const body = e.body as { error_code?: string } | undefined;
  return body?.error_code;
}

export function upsertCreditAccounts(db: Pick<Db, "insert">, itemId: string, accounts: Plaid.AccountBase[]) {
  for (const a of accounts.filter((a) => a.type === "credit")) {
    db.insert(plaidAccounts)
      .values({ id: a.account_id, itemId, name: a.official_name ?? a.name, mask: a.mask ?? null })
      .onConflictDoUpdate({ target: plaidAccounts.id, set: { name: a.official_name ?? a.name, mask: a.mask ?? null } })
      .run();
  }
}

function toRow(t: Plaid.Transaction) {
  return {
    id: t.transaction_id,
    accountId: t.account_id,
    date: t.date,
    amountCents: Math.round(t.amount * 100),
    name: t.name,
    merchantName: t.merchant_name ?? null,
    plaidCategory: t.personal_finance_category?.detailed ?? null,
    pending: t.pending,
  };
}

async function fetchChanges(client: PlaidClient, accessToken: string, cursor: string | undefined) {
  const changes = { added: [] as Plaid.Transaction[], modified: [] as Plaid.Transaction[], removed: [] as string[], accounts: [] as Plaid.AccountBase[] };
  let hasMore = true;
  while (hasMore) {
    const page = await client.transactions.sync({ access_token: accessToken, cursor, count: 500 });
    changes.added.push(...page.added);
    changes.modified.push(...page.modified);
    changes.removed.push(...page.removed.map((r) => r.transaction_id));
    changes.accounts = page.accounts;
    cursor = page.next_cursor || cursor;
    hasMore = page.has_more;
  }
  return { ...changes, cursor };
}

async function onItemBroken(institutionName: string, error: string) {
  if (!process.env.PUSHOVER_TOKEN) return;
  await sendPushover({
    title: `cardsharp: reconnect ${institutionName}`,
    message: `Plaid sync for ${institutionName} failed (${error}). Open Accounts and use Reconnect.`,
    url: process.env.APP_BASE_URL ? `${process.env.APP_BASE_URL}/accounts` : undefined,
  }).catch((err) => console.error("Pushover failed:", err instanceof Error ? err.message : err));
}

const itemLocks = new Map<string, Promise<unknown>>();

export function syncItem(db: Db, client: PlaidClient, itemId: string) {
  const run = (itemLocks.get(itemId) ?? Promise.resolve()).then(() => syncItemUnlocked(db, client, itemId));
  itemLocks.set(itemId, run.catch(() => undefined));
  return run;
}

async function syncItemUnlocked(db: Db, client: PlaidClient, itemId: string) {
  const item = db.select().from(plaidItems).where(eq(plaidItems.id, itemId)).get();
  if (!item) throw new Error(`Unknown Plaid item ${itemId}`);
  const accessToken = decrypt(item.accessTokenEnc);

  for (let attempt = 1; ; attempt++) {
    try {
      const changes = await fetchChanges(client, accessToken, item.cursor ?? undefined);
      db.transaction((tx) => {
        upsertCreditAccounts(tx, itemId, changes.accounts);
        const known = new Set(
          tx.select({ id: plaidAccounts.id }).from(plaidAccounts).where(eq(plaidAccounts.itemId, itemId)).all().map((a) => a.id),
        );
        for (const t of [...changes.added, ...changes.modified]) {
          if (!known.has(t.account_id)) continue;
          const { id, ...rest } = toRow(t);
          const fromPending = t.pending_transaction_id
            ? tx.select({ overrideCategoryId: transactions.overrideCategoryId }).from(transactions).where(eq(transactions.id, t.pending_transaction_id)).get()
            : undefined;
          tx.insert(transactions)
            .values({ id, ...rest, overrideCategoryId: fromPending?.overrideCategoryId ?? null })
            .onConflictDoUpdate({ target: transactions.id, set: rest })
            .run();
        }
        for (const id of changes.removed) tx.delete(transactions).where(eq(transactions.id, id)).run();
        tx.update(plaidItems)
          .set({ cursor: changes.cursor ?? null, status: "ok", lastError: null, lastSyncedAt: new Date().toISOString() })
          .where(eq(plaidItems.id, itemId))
          .run();
      });
      return { added: changes.added.length, modified: changes.modified.length, removed: changes.removed.length };
    } catch (e) {
      const code = plaidErrorCode(e);
      if (code === "TRANSACTIONS_SYNC_MUTATION_DURING_PAGINATION" && attempt < 3) continue;
      const lastError = code ?? (e instanceof Error ? e.message : String(e));
      db.update(plaidItems)
        .set({ status: code === "ITEM_LOGIN_REQUIRED" ? "login_required" : "error", lastError })
        .where(eq(plaidItems.id, itemId))
        .run();
      if (item.status === "ok") await onItemBroken(item.institutionName, lastError);
      throw e;
    }
  }
}

export async function syncAll(db: Db, client: PlaidClient) {
  for (const { id } of db.select({ id: plaidItems.id }).from(plaidItems).all()) {
    try {
      await syncItem(db, client, id);
    } catch (e) {
      console.error(`Plaid sync failed for item ${id}:`, plaidErrorCode(e) ?? (e instanceof Error ? e.message : e));
    }
  }
}

let running: Promise<void> | undefined;

export function syncAllOnce(db: Db, client: PlaidClient): Promise<void> {
  running ??= syncAll(db, client).finally(() => {
    running = undefined;
  });
  return running;
}
