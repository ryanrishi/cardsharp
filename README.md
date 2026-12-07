# cardsharp

Self-hosted credit card rewards optimizer. It reads credit card transactions from Plaid, shows the points lost when the wrong card was used, tracks card credits before they expire, and tells you which card to use for a purchase.

## Development

```bash
cp .env.example .env.local
npm install
npm run dev
```

The SQLite database is created and seeded at `DATA_DIR/app.db` (default `./data`) on first start.

```bash
npm test
npm run db:generate   # after a change to src/db/schema.ts
```

## Card data

Seeded earn rates and credits come from the issuer pages and carry `sourceUrl` and `verifiedOn`. Issuers change terms; check those fields before you trust a rule.
