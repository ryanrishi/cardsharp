const POLL_MS = 2000;
const GIVE_UP_MS = 30000;
const issuer = location.hostname.endsWith("americanexpress.com") ? "amex" : "chase";

(async () => {
  const { extractTrackers, isTrackerPage } = await import(chrome.runtime.getURL("extract.js"));
  let page = null;
  let startedAt = 0;
  let lastSent = null;
  let reported = false;

  function expandAmexTrackers() {
    document.querySelector('button[aria-controls="trackerGrid"][aria-expanded="false"]')?.click();
  }

  setInterval(() => {
    if (location.href !== page) {
      page = location.href;
      startedAt = Date.now();
      lastSent = null;
      reported = false;
    }
    if (issuer === "amex") expandAmexTrackers();

    const trackers = extractTrackers(document, issuer);
    if (trackers.length) {
      const signature = JSON.stringify(trackers);
      if (signature !== lastSent) {
        lastSent = signature;
        chrome.runtime.sendMessage({ type: "snapshot", issuer, page, trackers });
      }
    } else if (!reported && isTrackerPage(page, issuer) && Date.now() - startedAt > GIVE_UP_MS) {
      reported = true;
      chrome.runtime.sendMessage({ type: "nothing-found", issuer, page });
    }
  }, POLL_MS);
})();
