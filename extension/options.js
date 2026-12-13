const input = document.getElementById("url");
const status = document.getElementById("status");

chrome.storage.sync.get({ appUrl: "http://192.168.4.236" }).then(({ appUrl }) => (input.value = appUrl));

document.getElementById("save").addEventListener("click", async () => {
  let origin;
  try {
    origin = new URL(input.value).origin;
  } catch {
    status.textContent = "Enter a full URL, for example http://192.168.4.236";
    return;
  }
  const granted = await chrome.permissions.request({ origins: [`${origin}/*`] });
  if (!granted) {
    status.textContent = "Chrome did not grant access to that URL, so the extension cannot send to it.";
    return;
  }
  await chrome.storage.sync.set({ appUrl: origin });
  status.textContent = `Saved. Trackers go to ${origin}/api/trackers.`;
});
