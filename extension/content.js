const POLL_MS = 2000;
const GIVE_UP_MS = 30000;
const RETRY_MS = [10000, 30000, 60000, 300000];
const issuer = location.hostname.endsWith("americanexpress.com") ? "amex" : "chase";

(async () => {
  const { extractTrackers, isTrackerPage } = await import(chrome.runtime.getURL("extract.js"));
  let page = null;
  let startedAt = 0;
  let lastSent = null;
  let reported = false;
  let sending = false;
  let failures = 0;
  let retryAt = 0;

  function expandAmexTrackers() {
    document.querySelector('button[aria-controls="trackerGrid"][aria-expanded="false"]')?.click();
  }

  setInterval(() => {
    if (location.href !== page) {
      page = location.href;
      startedAt = Date.now();
      lastSent = null;
      reported = false;
      failures = 0;
      retryAt = 0;
    }
    if (issuer === "amex") expandAmexTrackers();

    const trackers = extractTrackers(document, issuer);
    if (trackers.length) {
      const signature = JSON.stringify(trackers);
      if (signature !== lastSent && !sending && Date.now() >= retryAt) {
        sending = true;
        chrome.runtime
          .sendMessage({ type: "snapshot", issuer, page, trackers })
          .then((response) => response?.ok)
          .catch(() => false)
          .then((ok) => {
            sending = false;
            if (ok) {
              lastSent = signature;
              failures = 0;
            } else {
              retryAt = Date.now() + RETRY_MS[Math.min(failures, RETRY_MS.length - 1)];
              failures += 1;
            }
          });
      }
    } else if (!reported && isTrackerPage(page, issuer) && Date.now() - startedAt > GIVE_UP_MS) {
      reported = true;
      chrome.runtime.sendMessage({ type: "nothing-found", issuer, page });
    }
  }, POLL_MS);
})();
