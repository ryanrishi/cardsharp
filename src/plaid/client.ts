import { PlaidClient, PlaidEnvironment } from "plaid";

let instance: PlaidClient | undefined;

export function plaid(): PlaidClient {
  if (!instance) {
    const { PLAID_CLIENT_ID, PLAID_SECRET, PLAID_ENV } = process.env;
    if (!PLAID_CLIENT_ID || !PLAID_SECRET) throw new Error("PLAID_CLIENT_ID and PLAID_SECRET must be set");
    instance = new PlaidClient({
      environment: PLAID_ENV === "production" ? PlaidEnvironment.Production : PlaidEnvironment.Sandbox,
      clientId: PLAID_CLIENT_ID,
      secret: PLAID_SECRET,
    });
  }
  return instance;
}
