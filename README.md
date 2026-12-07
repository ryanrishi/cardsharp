# cardsharp

Self-hosted credit card rewards optimizer. It reads credit card transactions from Plaid, shows the points lost when the wrong card was used, tracks card credits before they expire, and tells you which card to use for a purchase.

## Development

```bash
cp .env.example .env.local   # add Plaid keys; APP_ENCRYPTION_KEY from `openssl rand -base64 32`
npm install
npm run dev
```

The SQLite database is created and seeded at `DATA_DIR/app.db` (default `./data`) on first start.

```bash
npm test
npm run db:generate   # after a change to src/db/schema.ts
```

## Plaid

Link banks on the Accounts page, then map each credit card account to a card. Transactions sync every 6 hours and on "Sync now". Plaid access tokens are stored encrypted with `APP_ENCRYPTION_KEY`.

On the Plaid Trial plan, every new link uses one of 10 slots and removing a link does not free it. Use Reconnect (Link update mode) for a bank that is already linked.

## Notifications

With `PUSHOVER_TOKEN` and `PUSHOVER_USER` set, a Pushover digest goes out on Sundays at 9:00 (`TZ`): missed value in the last 7 days, credits that expire in 14 days or less, and banks to reconnect. A bank that stops syncing sends an alert right away. Settings has "Send digest now".

## Ask AI

With `OPENAI_API_KEY` set, the "Which card?" page has an ask box. It sends your card rules and point values, this year's spend per card and category, unused credits, and past purchases at the merchant to OpenAI (`OPENAI_MODEL`, default `gpt-5.4-mini`) and streams the answer.

## Deploy

`main` builds `ghcr.io/ryanrishi/cardsharp:sha-<commit>` (linux/amd64). Run one replica with a persistent volume at `/data`; `GET /api/health` is the probe.

## Card data

Seeded earn rates and credits come from the issuer pages and carry `sourceUrl` and `verifiedOn`. Issuers change terms; check those fields before you trust a rule.
