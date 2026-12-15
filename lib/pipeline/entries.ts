import { alpaca } from "../alpaca/client";
import { gemini, BudgetHit } from "../ai/gemini";
import { PROMPTS } from "../ai/prompts";
import { numbersOk } from "../engine/numbers";
import { stopTarget } from "../engine/exits";
import { checkEntry } from "../engine/risk";
import { behindPace, threshold } from "../engine/score";
import { sizeEntry } from "../engine/size";
import { etDate, etDow, inEntryWindow } from "../time";
import { PILOT, loadConditions, type Db } from "./common";
import { priceContext } from "./assess";

const CHECK_VERDICT: Record<string, string> = { not_paused_no_kill: "TRADING_PAUSED", entry_window: "OUTSIDE_ENTRY_WINDOW", entry_weight: "CAP_EXCEEDED", symbol_cap: "CAP_EXCEEDED", cash_floor: "CASH_FLOOR", max_open: "MAX_OPEN_POSITIONS", max_per_day: "DAILY_LIMIT", universe: "ILLIQUID", evidence: "EVIDENCE_NOT_FOUND", not_dry: "TRADING_PAUSED", sane_numbers: "SIZE_TOO_SMALL" };

/** Entry sessions left from `now` through `end` (the final day counts half). */
export function remainingSessions(now: Date, end: string) {
  let n = 0;
  for (let i = 0; i < 7; i++) {
    const d = new Date(now.getTime() + i * 864e5), key = etDate(d);
    if (key > end) break;
    if (etDow(d) > 5) continue;
    n += key === end ? 0.5 : 1;
  }
  return n;
}

/** The model writes the words from stored facts, code checks every number; on any failure the deterministic template is used (reason_source records which). */
export async function writeReason(db: Db, f: { symbol: string; company: string; qty: number; px: number; weightPct: number; event: string; source: string; quote: string; materiality: number; gapPct: number; stop: number; target: number; holdDays: number }) {
  const facts = `Bought ${f.qty} ${f.symbol} at $${f.px.toFixed(2)} (${f.weightPct.toFixed(1)}% of the portfolio). ${f.company}: ${f.event}. Source ${f.source}. Quote: "${f.quote}". Materiality ${f.materiality} out of 5. The stock had moved ${f.gapPct}% from the previous close. Exit plan: stop $${f.stop.toFixed(2)}, target $${f.target.toFixed(2)}, sell within ${f.holdDays} trading days.`;
  const template = `${facts} This is a specific, company-level event, and the position is sized under the portfolio cap.`;
  try {
    const r = await gemini(db, { purpose: "reason", system: PROMPTS.reason.system, contents: [{ role: "user", parts: [{ text: facts }] }] });
    const t = r.text.trim();
    if (t && numbersOk(t, facts)) return { text: t, source: "llm" };
    console.warn("reason failed the number check, using template");
  } catch (e) { if (!(e instanceof BudgetHit)) console.error("reason call failed", e); }
  return { text: template, source: "template" };
}

export async function planEntries(db: Db, now = new Date(), dry = process.env.RUN_MODE === "dry", budgetMs = 40000) {
  const t0 = Date.now();
  const { version, c } = await loadConditions(db), { end } = PILOT();
  // Outside the entry window nothing is judged: a verdict is final, so a scan at 09:31 (window opens 09:35) used to mark the whole overnight queue OUTSIDE_ENTRY_WINDOW and lose it. The queue waits for the next scan inside the window.
  if (!inEntryWindow(now, c.timing, end)) return { threshold: c.score_threshold, behind: false, candidates: 0, placed: 0, deferred: 0, verdicts: {} as Record<string, number>, waiting: "entry window closed" };
  const a = alpaca();
  const [acct, pos] = await Promise.all([a.account(), a.positions()]);
  if (Number(acct.multiplier) !== 1) throw new Error(`margin multiplier is ${acct.multiplier}, expected 1`);
  const equity = Number(acct.equity), cash = Number(acct.cash), killActive = (await db`select 1 from kill_events where cleared_at is null limit 1`).length > 0;
  const positions = pos.map((p) => ({ symbol: p.symbol, marketValue: Number(p.market_value) }));
  const today = etDate(now);
  const newToday = Number((await db`select count(*)::int n from trades where mode='live' and (created_at at time zone 'America/New_York')::date = ${today}::date`)[0].n);
  const completed = Number((await db`select count(*)::int n from trades where mode='live' and status='closed'`)[0].n);
  const behind = behindPace({ completed, open: positions.length, target: c.min_completed_trades_target, remainingSessions: remainingSessions(now, end) });
  const thr = threshold(c, behind);
  const cands = await db`select a.id, a.news_id, a.ticker, a.score, a.score_components, a.guarded, i.headline, i.link_ok, i.source_key from news_assessments a join news_items i on i.id = a.news_id where a.verdict_code = 'PASSED_GUARDS' and a.stage = 'deep' order by a.score desc limit 20`;
  const out: Record<string, number> = {}, set = async (id: unknown, code: string) => { out[code] = (out[code] ?? 0) + 1; await db`update news_assessments set verdict_code=${code} where id=${id}`; };
  let placed = 0, openBuy = 0, deferred = 0;
  for (const [i, k] of cands.entries()) {
    if (Date.now() - t0 > budgetMs) { deferred = cands.length - i; console.warn("entries: time budget used, leaving", deferred, "candidates for the next run"); break; } // they stay PASSED_GUARDS and the next run takes them
    const sym = String(k.ticker), sc = Number(k.score), g = k.guarded as { company_name: string; event_type?: string; materiality: number; evidence_quotes: string[] };
    if (c.sources.disabled.includes(String(k.source_key)) || c.universe.exclude_symbols.includes(sym) || c.universe.exclude_event_types.includes(String(g.event_type))) { await set(k.id, "EXCLUDED_BY_RULES"); continue; }
    if (sc < thr) { await set(k.id, "BELOW_THRESHOLD"); continue; }
    const held = positions.some((p) => p.symbol === sym);
    if (held || (await db`select 1 from trades where symbol=${sym} and mode='live' and (created_at at time zone 'America/New_York')::date = ${today}::date limit 1`).length) { await set(k.id, held ? "ALREADY_HELD" : "REENTRY_BLOCKED"); continue; }
    let px;
    try { px = await priceContext(sym); } catch (e) { console.error("price context failed", sym, e); out.PRICE_UNAVAILABLE = (out.PRICE_UNAVAILABLE ?? 0) + 1; continue; } // transient: stays PASSED_GUARDS, retried next run
    if (px.gapPct > c.risk.max_gap_chase_pct) { await set(k.id, "PRICED_IN"); continue; }
    if (px.last < c.universe.min_price) { await set(k.id, "PRICE_TOO_LOW"); continue; }
    const limit = +(px.last * 1.003).toFixed(2), entryMax = c.max_position_pct - c.entry_buffer_pct;
    const sz = sizeEntry({ score: sc, behind, equity, limitPrice: limit, entryMaxPct: entryMax, gapPct: px.gapPct });
    if (!sz.qty) { await set(k.id, sz.reason === "SIZE_TOO_SMALL" ? "SIZE_TOO_SMALL" : "BELOW_THRESHOLD"); continue; }
    const { stopPct, targetPct } = stopTarget(px.atrPct, c.risk), stop = +(limit * (1 - stopPct / 100)).toFixed(2), target = +(limit * (1 + targetPct / 100)).toFixed(2);
    const corro = (k.score_components as { corroborating_news_ids?: string[] }).corroborating_news_ids ?? [];
    const reason = await writeReason(db, { symbol: sym, company: g.company_name, qty: sz.qty, px: limit, weightPct: (sz.qty * limit / equity) * 100, event: String(k.headline), source: String(k.source_key), quote: g.evidence_quotes[0], materiality: g.materiality, gapPct: px.gapPct, stop, target, holdDays: c.max_hold_trading_days });
    const risk = checkEntry({ plan: { symbol: sym, qty: sz.qty, limitPrice: limit, avgDollarVolume: px.avgDollarVolume, linkOk: k.link_ok === true, quotes: g.evidence_quotes.length, reasonOk: reason.text.length > 0 }, account: { equity, cash }, positions, openBuyNotional: openBuy, newToday: newToday + placed, c, killActive, inEntryWindow: inEntryWindow(now, c.timing, end), dry });
    const failed = risk.checks.find((x) => !x.ok);
    if (failed) { await set(k.id, failed.name === "not_paused_no_kill" && killActive ? "KILL_SWITCH" : failed.name === "universe" && px.last < c.universe.min_price ? "PRICE_TOO_LOW" : CHECK_VERDICT[failed.name] ?? "CAP_EXCEEDED"); continue; }
    const id = `ANC-${today.replace(/-/g, "")}-${sym}`;
    const inserted = await db`insert into trades(id, mode, symbol, company, side, status, news_id, corroborating_news_ids, primary_source_key, event_type, score, score_components, conditions_version, weight_target_pct, qty, entry_limit, entry_client_order_id, stop_price, target_price, reason_text, reason_source, risk_checks)
      values (${id}, 'live', ${sym}, ${g.company_name}, 'buy', 'pending', ${k.news_id}, ${corro}::uuid[], ${k.source_key}, ${g.event_type ?? null}, ${sc}, ${JSON.stringify({ ...(k.score_components as object), gap_pct: px.gapPct, atr_pct: px.atrPct, stop_pct: stopPct, target_pct: targetPct })}::jsonb, ${version}, ${(sz.qty * limit / equity) * 100}, ${sz.qty}, ${limit}, ${`${id}-E`}, ${stop}, ${target}, ${reason.text}, ${reason.source}, ${JSON.stringify(risk.checks)}::jsonb) on conflict (id) do nothing returning id`;
    if (!inserted.length) { console.warn("entries: trade", id, "already exists, another run placed it"); continue; } // not an error, and not ours to mark: the run that inserted it sets the verdict
    // The trade row exists before the order does, so an Alpaca order can never be unexplained. An error is checked against Alpaca first: a timeout may still have placed the order.
    let o: Awaited<ReturnType<typeof a.bracket>> | null = null;
    try { o = await a.bracket({ symbol: sym, qty: sz.qty, limit, stop, target, clientId: `${id}-E` }); }
    catch (e) {
      console.error("bracket order failed", sym, e);
      o = await a.orderByClientId(`${id}-E`).catch((x) => { console.error("order lookup failed", id, x); return null; });
      if (!o) {
        await db`update trades set status='rejected', exit_reason_code='ORDER_REJECTED', exit_reason_text=${String(e).slice(0, 200)}, updated_at=now() where id=${id}`;
        await db`insert into orders(alpaca_order_id, client_order_id, trade_id, kind, side, qty, type, limit_price, status, submitted_at, raw) values (${`rejected-${id}-E`}, ${`${id}-E`}, ${id}, 'entry', 'buy', ${sz.qty}, 'limit', ${limit}, 'rejected', now(), ${JSON.stringify({ error: String(e).slice(0, 300) })}::jsonb)`; // three of these in a row raise the order-rejection kill switch
        await set(k.id, "ORDER_REJECTED"); continue;
      }
    }
    await db`insert into orders(alpaca_order_id, client_order_id, trade_id, kind, side, qty, type, limit_price, status, submitted_at, raw) values (${o.id}, ${`${id}-E`}, ${id}, 'entry', 'buy', ${sz.qty}, 'limit', ${limit}, ${o.status}, now(), ${JSON.stringify(o)}::jsonb)`;
    await set(k.id, "TRADED"); placed++; openBuy += sz.qty * limit; positions.push({ symbol: sym, marketValue: sz.qty * limit });
  }
  return { threshold: thr, behind, candidates: cands.length, placed, deferred, verdicts: out };
}
