import { randomBytes } from "node:crypto";
import { eq } from "drizzle-orm";
import { PlaidError, type Plaid, type PlaidClient } from "plaid";
import { beforeEach, describe, expect, it } from "vitest";
import { openDb, type Db } from "@/db";
import { plaidItems, transactions } from "@/db/schema";
import { encrypt } from "@/lib/crypto";
import { syncItem } from "./sync";

process.env.APP_ENCRYPTION_KEY = randomBytes(32).toString("base64");

const credit = { account_id: "acc-credit", type: "credit", name: "Card", mask: "1234" } as Plaid.AccountBase;
const checking = { account_id: "acc-checking", type: "depository", name: "Checking", mask: "9999" } as Plaid.AccountBase;

const txn = (id: string, accountId: string, amount: number, extra: Partial<Plaid.Transaction> = {}) =>
  ({
    transaction_id: id,
    account_id: accountId,
    amount,
    date: "2026-11-01",
    name: "COFFEE SHOP",
    merchant_name: "Coffee Shop",
    pending: false,
    personal_finance_category: { primary: "FOOD_AND_DRINK", detailed: "FOOD_AND_DRINK_COFFEE" },
    ...extra,
  }) as Plaid.Transaction;

type Page = Partial<Plaid.TransactionsSyncResponse>;

function fakeClient(pages: (Page | Error)[]) {
  const calls: (string | undefined)[] = [];
  const client = {
    transactions: {
      sync: async ({ cursor }: { cursor?: string }) => {
        calls.push(cursor);
        const page = pages.shift();
        if (!page) throw new Error("no more pages");
        if (page instanceof Error) throw page;
        return { added: [], modified: [], removed: [], accounts: [credit, checking], next_cursor: "", has_more: false, ...page };
      },
    },
  } as unknown as PlaidClient;
  return { client, calls };
}

let db: Db;

beforeEach(() => {
  db = openDb(":memory:");
  db.insert(plaidItems).values({ id: "item", institutionName: "Bank", accessTokenEnc: encrypt("access") }).run();
});

describe("syncItem", () => {
  it("stores credit-card transactions across pages and saves the cursor", async () => {
    const { client, calls } = fakeClient([
      { added: [txn("t1", "acc-credit", 4.5)], next_cursor: "c1", has_more: true },
      { added: [txn("t2", "acc-checking", 10)], next_cursor: "c2", has_more: false },
    ]);

    await syncItem(db, client, "item");

    expect(calls).toEqual([undefined, "c1"]);
    expect(db.select().from(transactions).all()).toMatchObject([
      { id: "t1", amountCents: 450, merchantName: "Coffee Shop", plaidCategory: "FOOD_AND_DRINK_COFFEE" },
    ]);
    expect(db.select().from(plaidItems).get()).toMatchObject({ cursor: "c2", status: "ok" });
  });

  it("applies modified and removed transactions and keeps overrides", async () => {
    await syncItem(db, fakeClient([{ added: [txn("t1", "acc-credit", 4.5), txn("t2", "acc-credit", 3)], next_cursor: "c1" }]).client, "item");
    db.update(transactions).set({ overrideCategoryId: "dining" }).where(eq(transactions.id, "t1")).run();

    await syncItem(
      db,
      fakeClient([{ modified: [txn("t1", "acc-credit", 5)], removed: [{ transaction_id: "t2" } as Plaid.RemovedTransaction], next_cursor: "c2" }]).client,
      "item",
    );

    expect(db.select().from(transactions).all()).toMatchObject([{ id: "t1", amountCents: 500, overrideCategoryId: "dining" }]);
  });

  it("keeps the old cursor when Plaid returns an empty one", async () => {
    await syncItem(db, fakeClient([{ next_cursor: "c1" }]).client, "item");
    await syncItem(db, fakeClient([{ next_cursor: "" }]).client, "item");
    expect(db.select().from(plaidItems).get()?.cursor).toBe("c1");
  });

  it("marks the item when the bank login expires", async () => {
    const error = new PlaidError({ statusCode: 400, body: { error_code: "ITEM_LOGIN_REQUIRED" } });
    await expect(syncItem(db, fakeClient([error]).client, "item")).rejects.toBe(error);
    expect(db.select().from(plaidItems).get()).toMatchObject({ status: "login_required", lastError: "ITEM_LOGIN_REQUIRED" });
  });

  it("restarts pagination when Plaid data changes during sync", async () => {
    const mutation = new PlaidError({ statusCode: 400, body: { error_code: "TRANSACTIONS_SYNC_MUTATION_DURING_PAGINATION" } });
    const { client, calls } = fakeClient([{ next_cursor: "c1", has_more: true }, mutation, { added: [txn("t1", "acc-credit", 1)], next_cursor: "c2" }]);
    await syncItem(db, client, "item");
    expect(calls).toEqual([undefined, "c1", undefined]);
    expect(db.select().from(transactions).all()).toHaveLength(1);
  });

  it("carries a category override from a pending purchase to the posted one", async () => {
    await syncItem(db, fakeClient([{ added: [txn("p1", "acc-credit", 4.5, { pending: true })], next_cursor: "c1" }]).client, "item");
    db.update(transactions).set({ overrideCategoryId: "dining" }).where(eq(transactions.id, "p1")).run();

    await syncItem(
      db,
      fakeClient([
        {
          added: [txn("t1", "acc-credit", 4.5, { pending_transaction_id: "p1" })],
          removed: [{ transaction_id: "p1" } as Plaid.RemovedTransaction],
          next_cursor: "c2",
        },
      ]).client,
      "item",
    );

    expect(db.select().from(transactions).all()).toMatchObject([{ id: "t1", pending: false, overrideCategoryId: "dining" }]);
  });

  it("runs syncs of the same item one at a time", async () => {
    let active = 0;
    let maxActive = 0;
    const client = {
      transactions: {
        sync: async () => {
          maxActive = Math.max(maxActive, ++active);
          await new Promise((r) => setTimeout(r, 5));
          active--;
          return { added: [], modified: [], removed: [], accounts: [], next_cursor: "c", has_more: false };
        },
      },
    } as unknown as PlaidClient;

    await Promise.all([syncItem(db, client, "item"), syncItem(db, client, "item")]);
    expect(maxActive).toBe(1);
  });
});
