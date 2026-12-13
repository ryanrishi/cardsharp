const ISSUERS = { amex: "Amex", chase: "Chase" };
const money = (cents) => `$${(cents / 100).toFixed(2)}`;

function el(tag, props = {}, ...children) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
}

document.getElementById("options").addEventListener("click", () => chrome.runtime.openOptionsPage());

const [{ appUrl }, statuses] = await Promise.all([
  chrome.storage.sync.get({ appUrl: "http://192.168.4.236" }),
  chrome.storage.local.get(Object.keys(ISSUERS).map((i) => `status.${i}`)),
]);
document.getElementById("url").textContent = appUrl;
if (!(await chrome.permissions.contains({ origins: [`${new URL(appUrl).origin}/*`] }))) {
  document.body.prepend(el("p", { className: "error", textContent: "Chrome cannot send to cardsharp yet. Click 'change', then Save, and allow access." }));
}

const root = document.getElementById("issuers");
for (const [issuer, label] of Object.entries(ISSUERS)) {
  const status = statuses[`status.${issuer}`];
  root.append(el("h2", { textContent: label }));
  if (!status) {
    root.append(el("div", { className: "muted", textContent: "Not read yet. Open the benefits page while signed in." }));
    continue;
  }
  root.append(el("div", { className: "muted", textContent: `Read ${new Date(status.at).toLocaleString()} from ${status.page}` }));
  if (status.error) root.append(el("div", { className: "error", textContent: status.error }));
  const linked = new Map((status.saved ?? []).map((s) => [s.name, s.credit]));
  const rows = status.trackers.map((t) =>
    el(
      "tr",
      {},
      el("td", {}, t.name, el("div", { className: "muted", textContent: status.saved ? (linked.get(t.name) ? `→ ${linked.get(t.name)}` : "→ not linked (fix in cardsharp Settings)") : "" })),
      el("td", { className: "num", textContent: `${money(t.usedCents)} / ${money(t.totalCents)}${t.periodEnd ? ` · ends ${t.periodEnd}` : ""}` }),
    ),
  );
  if (rows.length) root.append(el("table", {}, ...rows));
}
