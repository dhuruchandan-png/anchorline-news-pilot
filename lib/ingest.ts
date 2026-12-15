import { createHash } from "node:crypto";
import { alpaca, type AlpacaNews } from "./alpaca/client";
import type { sql } from "./db";
import { linkOk } from "./links";
import { clean, getText, parseRss, type NewsItem } from "./sources/rss";
import { fetchSec8K, secUaHasContact } from "./sources/sec";

type Db = ReturnType<typeof sql>;
const FEEDS: { provider: string; sourceKey: string; url: string }[] = [
  { provider: "prnewswire", sourceKey: "prnewswire", url: "https://www.prnewswire.com/rss/news-releases-list.rss" },
  // GlobeNewswire and Business Wire answered 403 to an honest client on 2026-12-08, so they are not used (no spoofing).
];
const hash = (s: string) => createHash("sha256").update(s.toLowerCase().replace(/\W+/g, " ").trim()).digest("hex");

/** Alpaca's news feed. Its `source` field is the real publisher (on 2026-12-08 every item said "fiscal.ai", not Benzinga), so the source key is `alpaca:<source>` and trust is learned per publisher. */
export function fromAlpacaNews(n: AlpacaNews): NewsItem {
  const body = clean(n.content || n.summary || ""), sourceKey = `alpaca:${(n.source || "unknown").toLowerCase()}`;
  return { provider: "alpaca", providerId: String(n.id), sourceKey, url: n.url, headline: clean(n.headline), summary: clean(n.summary || body).slice(0, 400), body, symbols: n.symbols ?? [], publishedAt: new Date(n.created_at) };
}

/** Store new items once, link-check those that name a ticker, make sure a `sources` row exists for each source key. */
async function store(db: Db, items: NewsItem[], mode: string) {
  let added = 0, dup = 0, broken = 0;
  for (const it of items) {
    await db`insert into sources(source_key, display_name, provider, why_chosen, prior, alpha, beta, trust) values (${it.sourceKey}, ${it.sourceKey.replace("alpaca:", "") + " (via Alpaca news)"}, ${it.provider}, 'Seen in the Alpaca news feed; starts at a cautious prior and is learned from outcomes.', 0.45, 4.5, 5.5, 0.45) on conflict (source_key) do nothing`;
    const h = hash(it.headline + " " + it.body.slice(0, 300));
    const ins = await db`insert into news_items(mode, provider, provider_id, source_key, url, headline, summary, body_text, symbols, published_at, content_hash)
      select ${mode}, ${it.provider}, ${it.providerId}, ${it.sourceKey}, ${it.url}, ${it.headline}, ${it.summary}, ${it.body}, ${it.symbols}, ${it.publishedAt.toISOString()}, ${h}
      where not exists (select 1 from news_items where content_hash = ${h} and source_key = ${it.sourceKey}) on conflict (provider, provider_id) do nothing returning id`;
    if (!ins.length) { dup++; continue; }
    added++;
    if (!it.symbols.length) continue; // link check only items that can become a trade
    const l = await linkOk(it.url); if (!l.ok) broken++;
    await db`update news_items set link_ok=${l.ok}, link_status=${l.status}, final_url=${l.finalUrl}, link_checked_at=now() where id=${ins[0].id}`;
  }
  return { added, duplicates: dup, broken_links: broken };
}

/** Fetch every source, store new items once. A failed source is reported as fetch_failed, never as "no news". */
export async function ingestNews(db: Db, mode = "live") {
  const report: Record<string, unknown> = {};
  for (const f of FEEDS) {
    try { const items = parseRss(await getText(f.url), f.provider, f.sourceKey); report[f.provider] = { status: "ok", fetched: items.length, ...(await store(db, items, mode)) }; }
    catch (e) { console.error("feed fetch_failed", f.provider, e); report[f.provider] = { status: "fetch_failed", error: String(e) }; }
  }
  const ua = process.env.SEC_USER_AGENT;
  if (!ua) report.sec = { status: "skipped", reason: "SEC_USER_AGENT is not set (SEC requires a contact string)" };
  else if (!secUaHasContact(ua)) report.sec = { status: "skipped", reason: "SEC_USER_AGENT has no contact email, and SEC blocks requests without one" };
  else {
    try {
      const known = new Set((await db`select provider_id from news_items where provider='sec' and published_at > now() - interval '3 days'`).map((r) => String(r.provider_id)));
      const items = await fetchSec8K(ua, known); report.sec = { status: "ok", fetched: items.length, ...(await store(db, items, mode)) };
    } catch (e) { console.error("feed fetch_failed sec", e); report.sec = { status: "fetch_failed", error: String(e) }; }
  }
  if (process.env.ALPACA_KEY_ID && process.env.ALPACA_SECRET_KEY) {
    try {
      const a = alpaca(), start = new Date(Date.now() - 36 * 36e5).toISOString(), items: NewsItem[] = []; let token: string | undefined;
      for (let page = 0; page < 3; page++) { const r = await a.news({ start, pageToken: token }); items.push(...r.news.filter((n) => n.url && n.headline).map(fromAlpacaNews)); token = r.next_page_token ?? undefined; if (!token) break; }
      report.alpaca = { status: "ok", fetched: items.length, ...(await store(db, items, mode)) };
    } catch (e) { console.error("feed fetch_failed alpaca", e); report.alpaca = { status: "fetch_failed", error: String(e) }; }
  }
  return report;
}
