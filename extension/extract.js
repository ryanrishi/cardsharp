const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];

const clean = (text) => (text ?? "").replace(/\s+/g, " ").trim();
const toCents = (dollars) => Math.round(Number(String(dollars).replace(/[$,]/g, "")) * 100);
const pad = (n) => String(n).padStart(2, "0");
const iso = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

function usDate(text) {
  const [m, d, y] = text.split("/").map(Number);
  return iso(new Date(y, m - 1, d));
}

/** The last day of the last month named in text such as "received Jul - Dec": the latest such day that is not after the end of `today`'s month. */
function monthEnd(text, today) {
  const names = clean(text).toLowerCase().match(/\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\b/g);
  if (!names) return null;
  const month = MONTHS.indexOf(names.at(-1).slice(0, 3));
  const year = month > today.getMonth() ? today.getFullYear() - 1 : today.getFullYear();
  return iso(new Date(year, month + 1, 0));
}

const AMEX_CARD = '[role="group"][aria-label], [data-testid="tracker-component"]';

function amexTracker(card, today) {
  const name = clean(card.getAttribute("aria-label") || card.querySelector("h1, h2, h3, h4")?.textContent);
  if (!name) return null;

  const progress = card.querySelector("progress");
  let usedCents = toCents(progress?.getAttribute("value"));
  let totalCents = toCents(progress?.getAttribute("max"));
  const text = clean(card.textContent);
  if (!(totalCents > 0)) {
    const received = text.match(/\$([\d,.]+)\s+received/i);
    const toGo = text.match(/\$([\d,.]+)\s+to go/i);
    if (!received || !toGo) return null;
    usedCents = toCents(received[1]);
    totalCents = usedCents + toCents(toGo[1]);
  }
  if (!(totalCents > 0) || !(usedCents >= 0)) return null;

  const period = card.querySelector('[data-testid^="earned-period"], [data-testid="tracker-spent-section"]')?.textContent ?? text.match(/received[^$]*/i)?.[0];
  return { name, usedCents, totalCents, periodEnd: monthEnd(period, today) };
}

function amex(doc, today) {
  const cards = new Set([
    ...[...doc.querySelectorAll("progress")].map((p) => p.closest(AMEX_CARD)),
    ...[...doc.querySelectorAll('[data-testid="tracker-component"]')].map((c) => c.querySelector('[role="group"][aria-label]') ?? c),
  ]);
  cards.delete(null);
  const trackers = [...cards].map((card) => amexTracker(card, today)).filter(Boolean);
  return [...new Map(trackers.map((t) => [t.name, t])).values()];
}

function chase(doc) {
  const name = clean(
    (doc.querySelector('[data-testid="intro-benefit-title"]') ?? doc.querySelector('.benefits-details-container [role="heading"], .benefits-details-container h1'))?.textContent,
  ).replace(/\*+$/, "");
  if (!name) return [];

  const scope = doc.querySelector('[data-testid="benefit-status-tile"], [data-testid="benefits-details-container"]') ?? doc.body;
  const text = clean(scope.textContent);
  const amounts = text.match(/\$([\d,.]+)\s*\/\s*\$([\d,.]+)/);
  if (!amounts) return [];

  const goodThrough = text.match(/Good through\s+(\d{1,2}\/\d{1,2}\/\d{4})/i);
  const renews = text.match(/Renews\s+(\d{1,2}\/\d{1,2}\/\d{4})/i);
  let periodEnd = null;
  if (goodThrough) periodEnd = usDate(goodThrough[1]);
  else if (renews) {
    const next = new Date(usDate(renews[1]) + "T00:00:00");
    next.setDate(next.getDate() - 1);
    periodEnd = iso(next);
  }
  return [{ name, usedCents: toCents(amounts[1]), totalCents: toCents(amounts[2]), periodEnd }];
}

/** Reads the credit trackers shown on an issuer's benefits page. Returns [] when it finds none. */
export function extractTrackers(doc, issuer, today = new Date()) {
  return issuer === "amex" ? amex(doc, today) : chase(doc);
}

/** True when the URL is a page that must show trackers, so finding none is an error. */
export function isTrackerPage(url, issuer) {
  const u = new URL(url);
  return issuer === "amex" ? u.pathname.startsWith("/card-benefits/activity") : /benefits\/detail/.test(u.hash);
}
