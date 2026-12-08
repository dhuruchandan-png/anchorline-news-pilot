import { UA } from "./sources/rss";
/** Link check: GET with redirects, 8 s timeout. 200-399 = link_ok. An item whose link fails can never be a trade's cited source. */
export async function linkOk(url: string): Promise<{ ok: boolean; finalUrl: string; status: number | null }> {
  try {
    const u = new URL(url);
    // Hard limits: never LinkedIn or a blocked domain; the settings table's list is applied by the caller.
    if (/(^|\.)linkedin\.com$/i.test(u.hostname)) return { ok: false, finalUrl: url, status: null };
    const r = await fetch(url, { headers: { "User-Agent": UA }, redirect: "follow", signal: AbortSignal.timeout(8000) });
    return { ok: r.status >= 200 && r.status < 400, finalUrl: r.url || url, status: r.status };
  } catch (e) { console.warn("link check failed", url, String(e)); return { ok: false, finalUrl: url, status: null }; }
}
