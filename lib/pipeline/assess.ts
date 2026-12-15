import { z } from "zod";
import { alpaca } from "../alpaca/client";
import { BudgetHit, gemini, parseJson, type Content } from "../ai/gemini";
import { Deep, guard } from "../ai/guards";
import { PROMPTS } from "../ai/prompts";
import { atrPct } from "../engine/exits";
import { freshness, isMuted, pickCorroborators, score } from "../engine/score";
import { lastClose, loadConditions, pool, validTickers, type Db } from "./common";

const Dir = z.string().nullish().transform((d) => (d === "bullish" || d === "bearish" ? d : "neutral") as "bullish" | "bearish" | "neutral"); // anything else (mixed, unclear) is treated as no direction
export const TriageItem = (z.object({ id: z.coerce.string(), relevant: z.boolean(), tickers: z.array(z.string()).nullish().transform((t) => t ?? []), event_type: z.string().nullish().transform((t) => t ?? "other"), direction: Dir, materiality_guess: z.coerce.number() }));
export type Item = { id: string; headline: string; summary: string; body_text: string; symbols: string[]; published_at: string; source_key: string; link_ok: boolean | null };
export const wrap = (i: Item) => `<news_item id="${i.id}">\n${i.headline}\n${i.body_text || i.summary}\n</news_item>`;

const TOOLS = [
  { name: "get_related_news", description: "Other stored news items about a symbol in the last hours (max 48), for corroboration and to check whether this is old news.", parameters: { type: "object", properties: { symbol: { type: "string" }, hours: { type: "number" } }, required: ["symbol"] } },
  { name: "get_price_context", description: "Previous close, latest price, gap percent from the previous close and 20-day average dollar volume for a symbol.", parameters: { type: "object", properties: { symbol: { type: "string" } }, required: ["symbol"] } },
  { name: "get_article_text", description: "Clean text of the original article at a URL when the feed text is short.", parameters: { type: "object", properties: { url: { type: "string" } }, required: ["url"] } },
];

export async function priceContext(symbol: string) {
  const a = alpaca(), snap = (await a.snapshots([symbol]))[symbol], bars = (await a.bars(symbol, new Date(Date.now() - 45 * 864e5).toISOString().slice(0, 10))).bars ?? [];
  const prev = snap?.prevDailyBar?.c, last = snap?.latestTrade?.p ?? snap?.dailyBar?.c, last20 = bars.slice(-20);
  if (!prev || !last) throw new Error(`no price data for ${symbol}`);
  return { symbol, prevClose: prev, last, atrPct: atrPct(bars), gapPct: +(((last / prev) - 1) * 100).toFixed(2), avgDollarVolume: last20.length ? last20.reduce((s, b) => s + b.c * b.v, 0) / last20.length : 0 };
}

export async function runTool(db: Db, name: string, args: Record<string, unknown>) {
  if (name === "get_price_context") return priceContext(String(args.symbol));
  if (name === "get_related_news") return (await db`select headline, source_key, published_at from news_items where ${String(args.symbol)} = any(symbols) and published_at > now() - make_interval(hours => ${Math.min(48, Number(args.hours ?? 48))}) order by published_at desc limit 8`);
  if (name === "get_article_text") { const { getText, clean } = await import("../sources/rss"); const u = String(args.url); if (/linkedin\.com/i.test(u)) return { error: "blocked domain" }; return { text: clean(await getText(u), 6000) }; }
  return { error: "unknown tool" };
}

/** Stage B: one item, at most 3 tool calls, then it must answer. */
export async function deepRead(db: Db, i: Item, run: (name: string, args: Record<string, unknown>) => Promise<unknown> = (n, a) => runTool(db, n, a)) {
  const contents: Content[] = [{ role: "user", parts: [{ text: wrap(i) }] }];
  let toolCalls = 0;
  for (;;) {
    const withTools = toolCalls < 3;
    const r = await gemini(db, { purpose: "deep_read", ref: i.id, system: PROMPTS.deep.system, contents, tools: withTools ? TOOLS : undefined, json: true });
    if (r.calls.length && withTools) {
      contents.push({ role: "model", parts: r.parts });
      const resp = [];
      for (const c of r.calls.slice(0, 3 - toolCalls)) { toolCalls++; let out: unknown; try { out = await run(c.name, c.args); } catch (e) { console.warn("tool failed", c.name, e); out = { error: String(e) }; } resp.push({ functionResponse: { name: c.name, response: { result: out } } }); }
      contents.push({ role: "user", parts: resp });
      continue;
    }
    return { out: Deep.parse(parseJson(r.text)), raw: r.text, toolCalls };
  }
}

/** Reads recent unassessed items. Every item ends with exactly one verdict code, so "why no trade" is complete. Fails closed on any AI error. */
export async function assessPending(db: Db, now = new Date(), limit = 30) {
  const { c } = await loadConditions(db), held = new Set((await db`select symbol from trades where status in ('open','pending') and mode='live'`).map((r) => String(r.symbol)));
  await db`delete from news_assessments where verdict_code = 'AI_UNAVAILABLE' and created_at > now() - interval '6 hours'`; // a transient AI failure is retried for 6 hours; the item is then read again and gets exactly one verdict
  const items = (await db`select i.id, i.headline, i.summary, i.body_text, i.symbols, i.published_at, i.source_key, i.link_ok from news_items i where i.mode='live' and i.published_at > now() - interval '72 hours' and not exists (select 1 from news_assessments a where a.news_id = i.id) order by i.published_at desc limit ${limit}`) as unknown as Item[];
  const tally: Record<string, number> = {}, put = async (i: Item, code: string, extra: Record<string, unknown> = {}) => {
    tally[code] = (tally[code] ?? 0) + 1;
    await db`insert into news_assessments(news_id, stage, ticker, output, guarded, guard_notes, tool_calls, verdict_code, score, score_components) values (${i.id}, ${extra.stage ?? "triage"}, ${(extra.ticker as string) ?? null}, ${JSON.stringify(extra.raw ?? null)}::jsonb, ${JSON.stringify(extra.guarded ?? null)}::jsonb, ${(extra.notes as string[] | undefined) ?? null}, ${(extra.toolCalls as number) ?? 0}, ${code}, ${(extra.score as number) ?? null}, ${JSON.stringify(extra.components ?? null)}::jsonb)`;
  };
  if (!items.length) return { items: 0 };
  const valid = await validTickers(c.universe.allowed_exchanges);
  const trustRows = await db`select source_key, trust from sources`, trust = (k: string) => c.sources.trust_overrides[k] ?? Number(trustRows.find((r) => r.source_key === k)?.trust ?? 0.5);
  const close = lastClose(now);
  const errors: string[] = [], deepQueue: Item[] = [], tri = new Map<string, z.infer<typeof TriageItem>>();
  const batches: Item[][] = [], t0 = Date.now(); let budgetHit = false;
  for (let n = 0; n < items.length; n += 10) batches.push(items.slice(n, n + 10));
  await pool(batches, 4, async (batch) => { // four triage calls at a time: the scan has to read a busy hour of news inside one 60 s function
    if (budgetHit || Date.now() - t0 > 20000) return; // stop starting new calls so the scan ends well inside the tick's 45 s deadline; unread items stay pending for the next scan
    try {
      const r = await gemini(db, { purpose: "triage", system: PROMPTS.triage.system, contents: [{ role: "user", parts: [{ text: batch.map((i) => wrap({ ...i, body_text: "", summary: i.summary.slice(0, 400) })).join("\n") }] }], json: true });
      const arr = parseJson(r.text); if (!Array.isArray(arr)) throw new Error("triage answer is not a list");
      for (const x of arr) { const t = TriageItem.safeParse(x); if (t.success) tri.set(t.data.id, t.data); else console.warn("triage: one item skipped, it stays unassessed for retry", JSON.stringify(t.error.issues).slice(0, 160)); }
    } catch (e) { console.error("triage failed, items left unassessed for retry", e); tally.AI_UNAVAILABLE = (tally.AI_UNAVAILABLE ?? 0) + batch.length; errors.push(String(e).slice(0, 300)); if (e instanceof BudgetHit) budgetHit = true; }
  });
  for (const i of items) {
    const t = tri.get(i.id); if (!t) continue;
    if (i.source_key === "macro" || t.event_type === "macro") { await put(i, "MACRO_CONTEXT"); continue; }
    const tickers = t.tickers.filter((x) => valid.has(x));
    if (!t.relevant || !tickers.length) { await put(i, t.relevant ? "TICKER_UNVERIFIED" : "NOT_RELEVANT", { raw: t }); continue; }
    if (t.materiality_guess < 3) { await put(i, "LOW_MATERIALITY", { raw: t, ticker: tickers[0] }); continue; }
    if (t.direction === "neutral") { await put(i, "NO_SPECIFIC_EVENT", { raw: t, ticker: tickers[0] }); continue; }
    if (t.direction === "bearish" && !tickers.some((x) => held.has(x)) && !c.allow_short) { await put(i, "BEARISH_NO_POSITION", { raw: t, ticker: tickers[0] }); continue; }
    deepQueue.push(i);
  }
  await pool(deepQueue, 3, async (i) => {
    if (Date.now() - t0 > 25000) return; // out of time (a deep read takes up to ~20 s): the item stays unassessed and the next scan reads it
    try {
      const { out, raw, toolCalls } = await deepRead(db, i), text = `${i.headline}\n${i.body_text || i.summary}`;
      const v = guard({ out, text, symbols: i.symbols, validTickers: valid, linkOk: i.link_ok === true, toolCalls, minMateriality: 3 });
      if (v.code !== "PASSED_GUARDS") { await put(i, v.code, { stage: "deep", ticker: out.ticker, raw, guarded: out, notes: v.notes, toolCalls }); return; }
      if (out.direction === "bearish") { await put(i, held.has(out.ticker) ? "NEWS_EXIT" : "BEARISH_NO_POSITION", { stage: "deep", ticker: out.ticker, raw, guarded: { ...out, evidence_quotes: v.quotes, key_numbers: v.numbers }, toolCalls }); return; }
      if (out.direction !== "bullish") { await put(i, "NO_SPECIFIC_EVENT", { stage: "deep", ticker: out.ticker, raw, toolCalls }); return; }
      const tr = trust(i.source_key), hrs = (close.getTime() - new Date(i.published_at).getTime()) / 36e5, fr = freshness(hrs);
      const sc = +score({ materiality: out.materiality, confidence: out.confidence, trust: tr, freshness: fr }).toFixed(3);
      let corro: string[] = [];
      if (isMuted(tr)) { // spec 6.2: a muted source needs a corroborating item from a source with trust >= 0.50 within 24 h
        const near = await db`select id, source_key from news_items where mode='live' and ${out.ticker} = any(symbols) and source_key <> ${i.source_key} and abs(extract(epoch from (published_at - ${new Date(i.published_at).toISOString()}::timestamptz))) <= 86400 limit 20`;
        corro = pickCorroborators(near as unknown as { id: string; source_key: string }[], i.source_key, trust, 0.5);
      }
      const components = { materiality: out.materiality, confidence: out.confidence, trust: tr, freshness: fr, hours_before_close: +hrs.toFixed(1), ...(corro.length ? { corroborating_news_ids: corro } : {}) };
      // PASSED_GUARDS rows are picked up by the entry planner, which applies pace, muted-source, gap, universe and risk rules.
      await put(i, isMuted(tr) && !corro.length ? "SOURCE_MUTED" : "PASSED_GUARDS", { stage: "deep", ticker: out.ticker, raw, guarded: { ...out, evidence_quotes: v.quotes, key_numbers: v.numbers }, score: sc, components, toolCalls, notes: v.notes });
    } catch (e) { console.error("deep read failed", i.id, e); await put(i, "AI_UNAVAILABLE", { stage: "deep" }); }
  });
  return { items: items.length, verdicts: tally, ...(errors.length ? { errors } : {}) };
}
