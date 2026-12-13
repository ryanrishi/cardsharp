# cardsharp trackers (Chrome extension)

Reads the credit trackers on the Amex and Chase benefit pages while you are signed in, and sends them to cardsharp (`POST /api/trackers`). It never signs in and never reads passwords.

## Install

1. Open `chrome://extensions` and turn on **Developer mode**.
2. Click **Load unpacked** and select this `extension/` folder.
3. Open the extension's options, check the cardsharp URL, click **Save**, and allow access.

## Use

- **Amex:** open Benefits → Benefits Activity (`global.americanexpress.com/card-benefits/...`). The extension clicks **Show All** and reads every tracker.
- **Chase:** open Benefits for the card and click a credit. Each detail page sends that one credit.

The popup shows what was read, when, and where each tracker is linked. Fix links in cardsharp under Settings → Issuer trackers.

## Tests

`npm test` from the repository root runs the parsers against the anonymized pages in `test/`.
