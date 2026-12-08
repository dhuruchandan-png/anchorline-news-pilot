import { UA } from "./sources/rss";

/** Major wires and publishers whose pages open in a browser but answer 401/403/429 to automated clients from cloud IPs. For these (and only these) an anti-bot status is accepted as "opens", and the status is stored so the dashboard can say so honestly. */
export const BOT_BLOCKING_PUBLISHERS = /(^|\.)(prnewswire|globenewswire|businesswire|accesswire|einpresswire|marketscreener|morningstar|streetinsider|reuters|bloomberg|wsj|barrons|cnbc|marketwatch|investing|benzinga|seekingalpha|yahoo|nasdaq|sec)\.(com|gov)$|^ir\.|^investors?\./i;
const ANTI_BOT = new Set([401, 403, 429, 999]);

/** Pure: does this status count as "the link opens"? 2xx/3xx always; an anti-bot status only for the publisher list above. Anything else (404, 410, 5xx, timeout) is a broken link. */
export function linkVerdict(status: number | null, host: string): { ok: boolean; blocked: boolean } {
  if (status == null) return { ok: false, blocked: false };
  if (status >= 200 && status < 400) return { ok: true, blocked: false };
  if (ANTI_BOT.has(status) && BOT_BLOCKING_PUBLISHERS.test(host)) return { ok: true, blocked: true };
  return { ok: false, blocked: false };
}

/** Link check: GET with redirects, 8 s timeout. An item whose link fails can never be a trade's cited source. */
export async function linkOk(url: string): Promise<{ ok: boolean; finalUrl: string; status: number | null; blocked: boolean }> {
  try {
    const u = new URL(url);
    if (/(^|\.)linkedin\.com$/i.test(u.hostname)) return { ok: false, finalUrl: url, status: null, blocked: false }; // hard limit: never fetch LinkedIn
    const r = await fetch(url, { headers: { "User-Agent": UA }, redirect: "follow", signal: AbortSignal.timeout(8000) });
    const v = linkVerdict(r.status, new URL(r.url || url).hostname);
    return { ok: v.ok, blocked: v.blocked, finalUrl: r.url || url, status: r.status };
  } catch (e) { console.warn("link check failed", url, String(e)); return { ok: false, finalUrl: url, status: null, blocked: false }; }
}
