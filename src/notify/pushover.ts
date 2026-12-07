export type PushoverMessage = { title: string; message: string; url?: string; urlTitle?: string };

const MAX_MESSAGE = 1024;
const TIMEOUT_MS = 10_000;

export async function sendPushover(m: PushoverMessage): Promise<void> {
  const { PUSHOVER_TOKEN, PUSHOVER_USER } = process.env;
  if (!PUSHOVER_TOKEN || !PUSHOVER_USER) throw new Error("PUSHOVER_TOKEN and PUSHOVER_USER must be set");
  const body = new URLSearchParams({
    token: PUSHOVER_TOKEN,
    user: PUSHOVER_USER,
    title: m.title,
    message: m.message.length > MAX_MESSAGE ? `${m.message.slice(0, MAX_MESSAGE - 1)}…` : m.message,
    ...(m.url && { url: m.url, url_title: m.urlTitle ?? m.url }),
  });
  const res = await fetch("https://api.pushover.net/1/messages.json", { method: "POST", body, signal: AbortSignal.timeout(TIMEOUT_MS) });
  if (!res.ok) throw new Error(`Pushover returned ${res.status}`);
}
