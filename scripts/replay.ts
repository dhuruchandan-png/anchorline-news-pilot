/**
 * Replay (spec 17): historical Alpaca news through the same triage prompt, deep read, guards, score, sizing and risk checks as the live
 * pipeline, with fills at the next 5-minute bar. No database, no orders. The stored conditions and source priors are read from the live app.
 *   npm run replay -- --from 2026-12-07 --to 2026-12-10 [--max 300] [--base https://...] [--out file.json]
 * shortcut: the routing between stages mirrors lib/pipeline/assess.ts by hand (that code is tied to the database); keep the two in step.
 * Not simulated: learning (trust stays at the prior), news exits on held positions, corroboration for muted sources, the pilot kill switches.
 */
import { config } from "dotenv";
import { writeFileSync } from "node:fs";
config({ path: ".env.local" });
import { alpaca, type AlpacaNews } from "../lib/alpaca/client";
import { gemini, parseJson } from "../lib/ai/gemini";
import { guard } from "../lib/ai/guards";
import { PROMPTS } from "../lib/ai/prompts";
import { atrPct, stopTarget } from "../lib/engine/exits";
import { checkEntry } from "../lib/engine/risk";
import { behindPace, freshness, isMuted, score, threshold } from "../lib/engine/score";
import { sizeEntry } from "../lib/engine/size";
import { fromAlpacaNews } from "../lib/ingest";
import { linkOk } from "../lib/links";
import { TriageItem, deepRead, runTool, wrap, type Item } from "../lib/pipeline/assess";
import { lastClose, pool, validTickers, type Cond, type Db } from "../lib/pipeline/common";
import { remainingSessions } from "../lib/pipeline/entries";
import { addTradingDays, etAt, etDate, etDow } from "../lib/time";

type Bar = { t: string; o: number; h: number; l: number; c: number; v: number };
const arg = (k: string, d?: string) => { const i = process.argv.indexOf(`--${k}`); return i > 0 ? process.argv[i + 1] : d; };
const FROM = arg("from") ?? "", TO = arg("to") ?? "", MAX = Number(arg("max", "0")), BASE = arg("base", "https://anchorline-news-pilot.vercel.app")!, OUT = arg("out");
if (!/^\d{4}-\d\d-\d\d$/.test(FROM) || !/^\d{4}-\d\d-\d\d$/.test(TO)) throw new Error("usage: npm run replay -- --from YYYY-MM-DD --to YYYY-MM-DD");
const addDays = (d: string, n: number) => new Date(new Date(`${d}T12:00:00Z`).getTime() + n * 864e5).toISOString().slice(0, 10);
const yesterday = arg("data-end") ?? new Date(Date.now() - 864e5).toISOString().slice(0, 10); // --data-end YYYY-MM-DD lets a run reach the most recent finished day; // a date-only `end` covers that whole day; today's SIP data is not allowed on the free plan
const isoDay = (t: string) => t.slice(0, 10);
const first = (...d: Date[]) => d.reduce((x, y) => (x <= y ? x : y));

// A dropped connection or failed DNS lookup (no response at all) is retried with a growing pause, for every outside call including the model's.
// A first run lost 40% of its headlines to a few minutes of DNS failures; a call that got an answer is never repeated, so nothing is billed twice.
const realFetch = globalThis.fetch;
globalThis.fetch = (async (...a: Parameters<typeof fetch>) => {
  for (let i = 0; ; i++) {
    try { return await realFetch(...a); }
    catch (e) { if (!(e instanceof TypeError) || i >= 7) throw e; const wait = Math.min(2 ** (i + 1), 30); console.warn(`network down, retry ${i + 1}/7 in ${wait}s:`, String((e as { cause?: unknown }).cause ?? e).slice(0, 80)); await new Promise((r) => setTimeout(r, wait * 1000)); }
  }
}) as typeof fetch;

// A fake database that only records what the model cost: the gateway logs every call there.
let costUsd = 0, calls = 0;
const fakeDb = ((s: TemplateStringsArray, ...v: unknown[]) => {
  const q = s.join("?");
  if (/sum\(cost_usd\)/.test(q)) return Promise.resolve([{ s: 0 }]);
  if (/insert into llm_calls/.test(q)) { calls++; costUsd += Number(v[4] ?? 0); }
  return Promise.resolve([]);
}) as unknown as Db;

// This machine's network drops now and then, so every outside call is tried up to four times; each failure is logged.
async function retry<T>(f: () => Promise<T>, n = 4): Promise<T> { for (let i = 1; ; i++) { try { return await f(); } catch (e) { if (i >= n) throw e; console.warn(`retry ${i}/${n - 1}:`, String(e).slice(0, 100)); await new Promise((r) => setTimeout(r, 2000 * i)); } } }
const getJson = <T>(url: string): Promise<T> => retry(async () => { const r = await fetch(url, { signal: AbortSignal.timeout(20000) }); if (!r.ok) throw new Error(`${url} → ${r.status}`); return await r.json() as T; });

async function main() {
  const a = alpaca();
  const c = (await getJson<{ current: Cond }>(`${BASE}/api/conditions`)).current;
  const prior = new Map((await getJson<{ sources: { k: string; prior: number }[] }>(`${BASE}/api/sources`)).sources.map((s) => [s.k, s.prior]));
  const trust = (k: string) => c.sources.trust_overrides[k] ?? prior.get(k) ?? 0.5;
  const valid = await retry(() => validTickers(c.universe.allowed_exchanges));
  const weekEnd = addDays(FROM, 5 - etDow(etAt(FROM, "12:00"))); // the Friday of the replay week plays the pilot's last day
  const sessions: string[] = []; for (let d = FROM; d <= TO; d = addDays(d, 1)) if (etDow(etAt(d, "12:00")) <= 5) sessions.push(d);

  // 1. news, once per headline and source
  const seen = new Set<string>(), news: Item[] = [], urls = new Map<string, string>(); let token: string | undefined;
  for (let page = 0; page < 200; page++) {
    const r: { news: AlpacaNews[]; next_page_token: string | null } = await retry(() => a.news({ start: etAt(FROM, "00:00").toISOString(), end: etAt(addDays(TO, 1), "00:00").toISOString(), pageToken: token }));
    for (const n of r.news) {
      if (!n.url || !n.headline) continue;
      const it = fromAlpacaNews(n), key = `${it.sourceKey}|${it.headline.toLowerCase().replace(/\W+/g, " ")}`;
      if (seen.has(key)) continue;
      seen.add(key); urls.set(it.providerId, it.url);
      news.push({ id: it.providerId, headline: it.headline, summary: it.summary, body_text: it.body, symbols: it.symbols, published_at: it.publishedAt.toISOString(), source_key: it.sourceKey, link_ok: null });
    }
    token = r.next_page_token ?? undefined; if (!token) break;
  }
  news.sort((x, y) => x.published_at.localeCompare(y.published_at));
  const items = MAX ? news.slice(0, MAX) : news;
  console.log(`news: ${news.length} items ${FROM}..${TO}${MAX ? `, replaying the first ${items.length}` : ""}, ${sessions.length} sessions`);

  // price history, cached per symbol
  const daily = new Map<string, Promise<Bar[]>>(), dailyIex = new Map<string, Promise<Bar[]>>();
  const dailyOf = (s: string, feed?: string) => { const m = feed ? dailyIex : daily; if (!m.has(s)) m.set(s, retry(() => a.history(s, { timeframe: "1Day", start: addDays(FROM, -75), end: yesterday, feed })).then((r) => r.bars ?? [])); return m.get(s)!; };
  const before = (bars: Bar[], day: string) => bars.filter((b) => isoDay(b.t) < day);
  const avgDollar = (bars: Bar[]) => { const l = bars.slice(-20); return l.length ? l.reduce((s, b) => s + b.c * b.v, 0) / l.length : 0; };
  const tools = (i: Item) => async (name: string, args: Record<string, unknown>): Promise<unknown> => {
    const at = new Date(i.published_at);
    if (name === "get_price_context") {
      const sym = String(args.symbol), bars = await dailyOf(sym), day = etDate(at), prev0 = before(bars, day), prev = prev0[prev0.length - 1];
      if (!prev) return { error: `no price data for ${sym}` };
      const today = bars.find((b) => isoDay(b.t) === day), inSession = today && at >= etAt(day, "09:30") && at < etAt(day, "16:00"), last = inSession ? today.o : prev.c; // no peeking past the news time
      return { symbol: sym, prevClose: prev.c, last, atrPct: atrPct(prev0), gapPct: +(((last / prev.c) - 1) * 100).toFixed(2), avgDollarVolume: avgDollar(prev0) };
    }
    if (name === "get_related_news") { const sym = String(args.symbol); return news.filter((n) => n.symbols.includes(sym) && n.published_at < i.published_at && new Date(n.published_at).getTime() > at.getTime() - 48 * 36e5).slice(-8).map((n) => ({ headline: n.headline, source_key: n.source_key, published_at: n.published_at })); }
    return runTool(fakeDb, name, args);
  };

  // 2. triage in batches of 10, then the deep read for what survives (the model reads; code routes)
  const tally: Record<string, number> = {}, bump = (k: string, n = 1) => { tally[k] = (tally[k] ?? 0) + n; };
  const tri = new Map<string, ReturnType<typeof TriageItem.parse>>(), batches: Item[][] = [];
  for (let n = 0; n < items.length; n += 10) batches.push(items.slice(n, n + 10));
  await pool(batches, 4, async (batch) => {
    try {
      const r = await gemini(fakeDb, { purpose: "triage", system: PROMPTS.triage.system, contents: [{ role: "user", parts: [{ text: batch.map((i) => wrap({ ...i, body_text: "", summary: i.summary.slice(0, 400) })).join("\n") }] }], json: true });
      const arr = parseJson(r.text); if (!Array.isArray(arr)) throw new Error("triage answer is not a list");
      for (const x of arr) { const t = TriageItem.safeParse(x); if (t.success) tri.set(t.data.id, t.data); }
    } catch (e) { console.error("triage batch failed", String(e).slice(0, 160)); bump("AI_UNAVAILABLE", batch.length); }
  });
  const deepQueue: Item[] = [];
  for (const i of items) {
    const t = tri.get(i.id); if (!t) continue;
    const tickers = t.tickers.filter((x) => valid.has(x));
    if (t.event_type === "macro") bump("MACRO_CONTEXT");
    else if (!t.relevant || !tickers.length) bump(t.relevant ? "TICKER_UNVERIFIED" : "NOT_RELEVANT");
    else if (t.materiality_guess < 3) bump("LOW_MATERIALITY");
    else if (t.direction === "neutral") bump("NO_SPECIFIC_EVENT");
    else if (t.direction === "bearish") bump("BEARISH_NO_POSITION");
    else deepQueue.push(i);
  }
  type Cand = { i: Item; ticker: string; score: number; at: Date; quotes: number };
  const cands: Cand[] = [];
  await pool(deepQueue, 4, async (i) => {
    try {
      const { out, toolCalls } = await deepRead(fakeDb, i, tools(i)), text = `${i.headline}\n${i.body_text || i.summary}`, link = await linkOk(urls.get(i.id) ?? "");
      const v = guard({ out, text, symbols: i.symbols, validTickers: valid, linkOk: link.ok, toolCalls, minMateriality: 3 });
      if (v.code !== "PASSED_GUARDS") { bump(v.code); return; }
      if (out.direction !== "bullish") { bump(out.direction === "bearish" ? "BEARISH_NO_POSITION" : "NO_SPECIFIC_EVENT"); return; }
      const published = new Date(i.published_at), at = new Date(published.getTime() + 5 * 60000), tr = trust(i.source_key); // the live scan reads a new item within about 5 minutes
      const sc = +score({ materiality: out.materiality, confidence: out.confidence, trust: tr, freshness: freshness((lastClose(at).getTime() - published.getTime()) / 36e5) }).toFixed(3);
      if (isMuted(tr)) { bump("SOURCE_MUTED"); return; }
      bump("PASSED_GUARDS"); cands.push({ i, ticker: out.ticker, score: sc, at, quotes: v.quotes.length });
    } catch (e) { console.error("deep read failed", i.id, String(e).slice(0, 160)); bump("AI_UNAVAILABLE"); }
  });

  // 3. entries, in time order, against a simulated $100,000 account
  const finalDay = weekEnd, nextEntry = (t: Date): Date | null => {
    for (let n = 0; n < 8; n++) {
      const day = etDate(new Date(t.getTime() + n * 864e5)), start = etAt(day, c.timing.entry_start_et), last = etAt(day, day === finalDay ? c.timing.last_entry_et_final_day : c.timing.last_entry_et);
      if (etDow(start) <= 5 && t <= last) return t > start ? t : start;
    }
    return null;
  };
  type Pos = { sym: string; headline: string; source: string; score: number; entryAt: Date; exitAt: Date | null; qty: number; entryPx: number; markPx: number; reason: string; notional: number; pnl: number };
  const book: Pos[] = [], gate: Record<string, number> = {}, g = (k: string) => { gate[k] = (gate[k] ?? 0) + 1; };
  let iexWouldReject = 0;
  const queue = cands.map((k) => ({ ...k, entry: nextEntry(k.at) })).sort((x, y) => (x.entry?.getTime() ?? 0) - (y.entry?.getTime() ?? 0) || y.score - x.score);
  for (const k of queue) {
    if (!k.entry) { g("OUTSIDE_ENTRY_WINDOW"); continue; }
    const sym = k.ticker, te = k.entry, day = etDate(te);
    const open = book.filter((p) => p.entryAt <= te && (!p.exitAt || p.exitAt > te)), done = book.filter((p) => p.exitAt && p.exitAt <= te);
    const equity = 100000 + done.reduce((s, p) => s + p.pnl, 0), cash = equity - open.reduce((s, p) => s + p.notional, 0);
    const behind = behindPace({ completed: done.length, open: open.length, target: c.min_completed_trades_target, remainingSessions: remainingSessions(te, weekEnd) });
    if (k.score < threshold(c, behind)) { g("BELOW_THRESHOLD"); continue; }
    if (open.some((p) => p.sym === sym)) { g("ALREADY_HELD"); continue; }
    if (book.some((p) => p.sym === sym && etDate(p.entryAt) === day)) { g("REENTRY_BLOCKED"); continue; }
    const hist = before(await dailyOf(sym), day), prev = hist[hist.length - 1];
    if (!prev) { g("PRICE_UNAVAILABLE"); continue; }
    const exitDay = addTradingDays(day, c.max_hold_trading_days), end = [addDays(exitDay, 1), yesterday].sort()[0];
    const intr = (await retry(() => a.history(sym, { timeframe: "5Min", start: te.toISOString(), end }))).bars ?? [], fillIdx = intr.findIndex((b) => new Date(b.t) >= te);
    if (fillIdx < 0) { g("PRICE_UNAVAILABLE"); continue; }
    const px = intr[fillIdx].o, gap = +(((px / prev.c) - 1) * 100).toFixed(2);
    if (gap > c.risk.max_gap_chase_pct) { g("PRICED_IN"); continue; }
    if (px < c.universe.min_price) { g("PRICE_TOO_LOW"); continue; }
    const limit = +(px * 1.003).toFixed(2), sz = sizeEntry({ score: k.score, behind, equity, limitPrice: limit, entryMaxPct: c.max_position_pct - c.entry_buffer_pct, gapPct: gap });
    if (!sz.qty) { g(sz.reason ?? "BELOW_THRESHOLD"); continue; }
    const adv = avgDollar(hist);
    if (adv >= c.universe.min_avg_dollar_volume && avgDollar(before(await dailyOf(sym, "iex"), day)) < c.universe.min_avg_dollar_volume) iexWouldReject++;
    const { stopPct, targetPct } = stopTarget(atrPct(hist), c.risk), stop = +(limit * (1 - stopPct / 100)).toFixed(2), target = +(limit * (1 + targetPct / 100)).toFixed(2);
    const risk = checkEntry({ plan: { symbol: sym, qty: sz.qty, limitPrice: limit, avgDollarVolume: adv, linkOk: true, quotes: k.quotes, reasonOk: true }, account: { equity, cash }, positions: open.map((p) => ({ symbol: p.sym, marketValue: p.notional })), openBuyNotional: 0, newToday: book.filter((p) => etDate(p.entryAt) === day).length, c, killActive: false, inEntryWindow: true, dry: false });
    const failed = risk.checks.find((x) => !x.ok); if (failed) { g(`RISK:${failed.name}`); continue; }
    // exit: stop and target on 5-minute highs and lows (stop first when one bar touches both), time exit at 15:50 ET of day 3, pilot flatten on the last day
    const exitBy = first(etAt(exitDay, c.timing.time_exit_et), etAt(weekEnd, c.timing.flatten_pilot_end_et));
    let exitPx: number | null = null, exitAt: Date | null = null, reason = "open at data end";
    for (let j = fillIdx + 1; j < intr.length && exitPx == null; j++) {
      const b = intr[j], bt = new Date(b.t);
      if (bt >= exitBy) { exitPx = b.o; reason = "time exit"; }
      else if (b.o <= stop) { exitPx = b.o; reason = "stop"; }
      else if (b.l <= stop) { exitPx = stop; reason = "stop"; }
      else if (b.o >= target) { exitPx = b.o; reason = "target"; }
      else if (b.h >= target) { exitPx = target; reason = "target"; }
      if (exitPx != null) exitAt = bt;
    }
    const markPx = exitPx ?? intr[intr.length - 1].c;
    book.push({ sym, headline: k.i.headline, source: k.i.source_key, score: k.score, entryAt: te, exitAt, qty: sz.qty, entryPx: px, markPx, reason, notional: sz.qty * px, pnl: sz.qty * (markPx - px) });
    g("TRADED");
  }

  // 4. report
  const closed = book.filter((p) => p.exitAt), per = sessions.length || 1, weekly = +(book.length / per * 5).toFixed(1);
  const sum = (x: Pos[]) => x.reduce((s, p) => s + p.pnl, 0);
  console.log("\nassessment verdicts:", tally);
  console.log("entry gates:", gate);
  console.log("\nfunnel:", { newsItems: items.length, deepRead: deepQueue.length, passedGuards: cands.length, scoreAtLeast0_62: cands.filter((k) => k.score >= 0.62).length, scoreAtLeast0_50: cands.filter((k) => k.score >= 0.5).length, entered: book.length });
  console.log(`\ntrades (${book.length}) — day · symbol · score · source · fill · outcome`);
  for (const p of book) console.log(`${etDate(p.entryAt)} ${p.sym.padEnd(6)} ${p.score.toFixed(2)} ${p.source.padEnd(18)} ${p.qty}@${p.entryPx.toFixed(2)} → ${p.reason} ${(((p.markPx / p.entryPx) - 1) * 100).toFixed(1)}% ${p.pnl >= 0 ? "+" : ""}${p.pnl.toFixed(0)}`);
  console.log(`\nclosed ${closed.length}, still open at the end of the data ${book.length - closed.length}; realised ${sum(closed).toFixed(0)} USD, open marked ${sum(book.filter((p) => !p.exitAt)).toFixed(0)} USD`);
  console.log(`entries per session ${(book.length / per).toFixed(2)}; per five sessions ${weekly}`);
  console.log(`liquidity: ${iexWouldReject} candidates that pass the $${c.universe.min_avg_dollar_volume / 1e6}M floor on SIP volume would have failed it on IEX volume`);
  console.log(`model: ${calls} calls, $${costUsd.toFixed(2)}`);
  console.log(`GATE (spec 17: at least 25 trades a normal week at threshold ${c.score_threshold}): ${weekly >= 25 ? "PASS" : "FAIL"} (${weekly}); the brief's own target of 20 completed: ${weekly >= 20 ? "within reach" : "not reached"}`);
  if (OUT) writeFileSync(OUT, JSON.stringify({ from: FROM, to: TO, tally, gate, book, weekly, costUsd, cands: cands.map((k) => ({ ticker: k.ticker, score: k.score, at: k.at, published: k.i.published_at, source: k.i.source_key })) }, null, 1));
}
main().catch((e) => { console.error(e); process.exit(1); });
