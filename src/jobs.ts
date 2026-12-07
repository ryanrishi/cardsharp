import { Cron } from "croner";
import { getDb } from "@/db";
import { sendWeeklyDigest } from "@/notify/weekly";
import { plaid } from "@/plaid/client";
import { syncAllOnce } from "@/plaid/sync";

export function startJobs() {
  if (process.env.PLAID_CLIENT_ID) {
    new Cron("0 */6 * * *", { name: "plaid-sync", protect: true }, () => syncAllOnce(getDb(), plaid()));
  } else {
    console.warn("PLAID_CLIENT_ID is not set; scheduled Plaid sync is off");
  }

  if (process.env.PUSHOVER_TOKEN) {
    new Cron("0 9 * * 0", { name: "weekly-digest", protect: true, catch: (e) => console.error("Weekly digest failed:", e) }, async () => {
      await sendWeeklyDigest(getDb());
    });
  } else {
    console.warn("PUSHOVER_TOKEN is not set; weekly digest is off");
  }
}
