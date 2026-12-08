import { XMLParser } from "fast-xml-parser";
import { convert } from "html-to-text";

export type NewsItem = { provider: string; providerId: string; sourceKey: string; url: string; headline: string; summary: string; body: string; symbols: string[]; publishedAt: Date };
export const UA = "AnchorlinePilot/0.1 (news reader for a class paper-trading pilot)";

/** Ticker in the brackets newswires use: "(NASDAQ: ABCD)". */
const TICKER_RE = /\((?:NASDAQ|NYSE(?: American)?|NYSE MKT|AMEX|Nasdaq(?:GS|GM|CM)?)\s*:\s*([A-Z.]{1,6})\)/g;
export const tickersIn = (text: string) => [...new Set([...text.matchAll(TICKER_RE)].map((m) => m[1]))];
/** Feed text is data: strip tags and scripts, cap at 12k chars. */
export const clean = (html: string, cap = 12000) => convert(html ?? "", { wordwrap: false, selectors: [{ selector: "a", options: { ignoreHref: true } }, { selector: "img", format: "skip" }, { selector: "script", format: "skip" }, { selector: "style", format: "skip" }] }).slice(0, cap);

const arr = <T,>(x: T | T[] | undefined): T[] => (x == null ? [] : Array.isArray(x) ? x : [x]);
const txt = (x: unknown) => String((x as { "#text"?: string })?.["#text"] ?? x ?? "");

export function parseRss(xml: string, provider: string, sourceKey: string): NewsItem[] {
  const j = new XMLParser({ ignoreAttributes: false, cdataPropName: false, processEntities: true }).parse(xml);
  return arr(j?.rss?.channel?.item).flatMap((it: Record<string, unknown>) => {
    const url = txt(it.link).trim(), headline = clean(txt(it.title)), published = new Date(txt(it.pubDate));
    if (!url || !headline || Number.isNaN(+published)) { console.warn("rss: skipped malformed item", provider, headline.slice(0, 60)); return []; }
    const body = clean(txt(it["content:encoded"] ?? it.description));
    return [{ provider, providerId: txt(it.guid) || url, sourceKey, url, headline, summary: body.slice(0, 400), body, symbols: tickersIn(`${headline} ${body}`), publishedAt: published }];
  });
}

/** SEC "current filings" Atom: one entry per filing; the title reads "8-K - COMPANY (0001234567) (Filer)". */
export function parseSecAtom(xml: string): { cik: string; company: string; url: string; id: string; updated: Date }[] {
  const j = new XMLParser({ ignoreAttributes: false, attributeNamePrefix: "@_" }).parse(xml);
  return arr(j?.feed?.entry).flatMap((e: Record<string, unknown>) => {
    const m = /8-K\S*\s*-\s*(.+?)\s*\((\d{10})\)/.exec(txt(e.title)), href = (e.link as { "@_href"?: string })?.["@_href"], updated = new Date(txt(e.updated));
    if (!m || !href || Number.isNaN(+updated)) return [];
    return [{ company: m[1], cik: m[2], url: href, id: txt(e.id) || href, updated }];
  });
}

export async function getText(url: string, ms = 12000): Promise<string> {
  const r = await fetch(url, { headers: { "User-Agent": UA, Accept: "*/*" }, signal: AbortSignal.timeout(ms) });
  if (!r.ok) throw new Error(`${url} answered ${r.status}`);
  return r.text();
}
