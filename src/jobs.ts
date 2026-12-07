import { Cron } from "croner";
import { getDb } from "@/db";
import { plaid } from "@/plaid/client";
import { syncAllOnce } from "@/plaid/sync";

export function startJobs() {
  if (!process.env.PLAID_CLIENT_ID) {
    console.warn("PLAID_CLIENT_ID is not set; scheduled Plaid sync is off");
    return;
  }
  new Cron("0 */6 * * *", { name: "plaid-sync", protect: true }, () => syncAllOnce(getDb(), plaid()));
}
