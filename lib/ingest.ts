import { createHash } from "node:crypto";
import type { sql } from "./db";
import { linkOk } from "./links";
import { getText, parseRss, type NewsItem } from "./sources/rss";

type Db = ReturnType<typeof sql>;
const FEEDS: { provider: string; sourceKey: string; url: string }[] = [
  { provider: "prnewswire", sourceKey: "prnewswire", url: "https://www.prnewswire.com/rss/news-releases-list.rss" },
  // GlobeNewswire and Business Wire answered 403 to an honest client on 2026-12-08, so they are not used (no spoofing); re-test when keys for Alpaca news (Benzinga) exist.
];
const hash = (s: string) => createHash("sha256").update(s.toLowerCase().replace(/\W+/g, " ").trim()).digest("hex");

/** Fetch every feed, store new items once, link-check them. A failed feed is reported as fetch_failed, never as "no news". */
export async function ingestNews(db: Db, mode = "live") {
  const report: Record<string, unknown> = {};
  for (const f of FEEDS) {
    let items: NewsItem[];
    try { items = parseRss(await getText(f.url), f.provider, f.sourceKey); }
    catch (e) { console.error("feed fetch_failed", f.provider, e); report[f.provider] = { status: "fetch_failed", error: String(e) }; continue; }
    let added = 0, dup = 0, broken = 0;
    for (const it of items) {
      const h = hash(it.headline + " " + it.body.slice(0, 300));
      const ins = await db`insert into news_items(mode, provider, provider_id, source_key, url, headline, summary, body_text, symbols, published_at, content_hash)
        select ${mode}, ${it.provider}, ${it.providerId}, ${it.sourceKey}, ${it.url}, ${it.headline}, ${it.summary}, ${it.body}, ${it.symbols}, ${it.publishedAt.toISOString()}, ${h}
        where not exists (select 1 from news_items where content_hash = ${h} and source_key = ${it.sourceKey}) on conflict (provider, provider_id) do nothing returning id`;
      if (!ins.length) { dup++; continue; }
      added++;
      if (!it.symbols.length) continue; // link check only items that can become a trade
      const l = await linkOk(it.url); if (!l.ok) broken++;
      await db`update news_items set link_ok=${l.ok}, final_url=${l.finalUrl}, link_checked_at=now() where id=${ins[0].id}`;
    }
    report[f.provider] = { status: "ok", fetched: items.length, added, duplicates: dup, broken_links: broken };
  }
  return report;
}
