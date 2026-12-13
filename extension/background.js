const DEFAULT_URL = "http://192.168.4.236";

async function appUrl() {
  const { appUrl } = await chrome.storage.sync.get({ appUrl: DEFAULT_URL });
  return appUrl.replace(/\/+$/, "");
}

async function send(issuer, trackers) {
  const url = await appUrl();
  const response = await fetch(`${url}/api/trackers`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ issuer, trackers }),
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(body.error ?? `cardsharp answered ${response.status}`);
  return body.saved;
}

async function record(issuer, status) {
  await chrome.storage.local.set({ [`status.${issuer}`]: { at: new Date().toISOString(), ...status } });
}

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message.type === "snapshot") {
    send(message.issuer, message.trackers)
      .then(async (saved) => {
        await record(message.issuer, { page: message.page, trackers: message.trackers, saved });
        sendResponse({ ok: true });
      })
      .catch(async (e) => {
        await record(message.issuer, { page: message.page, trackers: message.trackers, error: `Could not send to cardsharp: ${e.message}` });
        sendResponse({ ok: false });
      });
    return true;
  } else if (message.type === "nothing-found") {
    record(message.issuer, { page: message.page, trackers: [], error: "No credit trackers found on this page. The issuer may have changed the page layout." });
  }
});
