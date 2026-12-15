import { clean, parseSecAtom, type NewsItem } from "./rss";

const ATOM = "https://www.sec.gov/cgi-bin/browse-edgar?action=getcurrent&type=8-K&count=100&output=atom";
const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** SEC asks for a descriptive User-Agent with contact details and under 10 requests a second. */
async function sget(url: string, ua: string) {
  const r = await fetch(url, { headers: { "User-Agent": ua, Accept: "*/*" }, signal: AbortSignal.timeout(12000) });
  if (!r.ok) throw new Error(`${url} answered ${r.status}`);
  return r.text();
}

/** SEC answers 403 ("Undeclared Automated Tool") to a User-Agent without a contact email, so without one we do not send the request at all. */
export const secUaHasContact = (ua: string | undefined) => !!ua && /[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+/.test(ua);

/** Pure: "Item 2.02 Results of Operations" style lines from a filing's text, first three. */
export const itemsOf = (text: string) => [...new Set([...text.matchAll(/Item\s+\d\.\d{2}\.?\s*[A-Z][^\n]{3,70}/g)].map((m) => m[0].replace(/\s+/g, " ").trim()))].slice(0, 3);
/** Pure: the primary document link on a filing index page (first .htm under /Archives that is not the index itself). */
export const primaryDoc = (indexHtml: string) => /href="(\/Archives\/edgar\/data\/[^"]+\.htm)"/.exec(indexHtml.replace(/href="([^"]*-index\.htm)"/g, ""))?.[1] ?? null;

let cache: { day: string; map: Map<string, string> } | null = null;
async function cikToTicker(ua: string) {
  const day = new Date().toISOString().slice(0, 10);
  if (cache?.day === day) return cache.map;
  const j = JSON.parse(await sget("https://www.sec.gov/files/company_tickers.json", ua)) as Record<string, { cik_str: number; ticker: string }>;
  cache = { day, map: new Map(Object.values(j).map((x) => [String(x.cik_str).padStart(10, "0"), x.ticker])) };
  return cache.map;
}

/** New 8-K filings as news items, newest first. `known` = provider ids already stored. Filings whose company has no ticker are skipped (they cannot become a trade). */
export async function fetchSec8K(ua: string, known: Set<string>, max = 10): Promise<NewsItem[]> {
  const entries = parseSecAtom(await sget(ATOM, ua)), map = await cikToTicker(ua), out: NewsItem[] = [];
  for (const e of entries) {
    if (out.length >= max) break;
    const ticker = map.get(e.cik);
    if (!ticker || known.has(e.id)) continue;
    await pause(200);
    let body = "";
    try {
      const doc = primaryDoc(await sget(e.url, ua));
      await pause(200);
      if (doc) body = clean(await sget(`https://www.sec.gov${doc}`, ua), 15000);
    } catch (err) { console.warn("sec filing text failed", e.url, String(err)); continue; } // no text, no quote to check later: skip rather than store a hollow item
    if (!body) continue;
    const items = itemsOf(body);
    out.push({ provider: "sec", providerId: e.id, sourceKey: "sec:8-K", url: e.url, headline: `${e.company} files Form 8-K${items.length ? `: ${items.join("; ")}` : ""}`.slice(0, 240), summary: body.slice(0, 400), body, symbols: [ticker], publishedAt: e.updated });
  }
  return out;
}
