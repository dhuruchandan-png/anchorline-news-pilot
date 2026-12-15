import { alpaca, type AlpacaOrder } from "../alpaca/client";
import { trust, update } from "../engine/learning";
import { addTradingDays, etAt, etDate } from "../time";
import { PILOT, loadConditions, type Db } from "./common";
import { evaluateKill, type KillType } from "../engine/kill";
import { CONSTITUTION } from "../constitution";
import { sendMail } from "../email/send";

/** Pure: money and excess-vs-SPY for a closed trade. Learning keys off excess, not raw P&L. */
export function closeMath(a: { entry: number; exit: number; qty: number; spyEntry: number | null; spyExit: number | null }) {
  const pnl = (a.exit - a.entry) * a.qty, ret = (a.exit / a.entry - 1) * 100;
  const spy = a.spyEntry && a.spyExit ? (a.spyExit / a.spyEntry - 1) * 100 : null;
  return { pnl: +pnl.toFixed(2), ret: +ret.toFixed(3), spy: spy == null ? null : +spy.toFixed(3), excess: +(ret - (spy ?? 0)).toFixed(3) };
}
export const exitReason = (clientId: string, o: AlpacaOrder): string => /-X$/.test(clientId) ? "TIME_EXIT" : /-F$/.test(clientId) ? "FLATTEN" : /-N$/.test(clientId) ? "NEWS_EXIT" : o.type === "stop" || o.type === "stop_limit" ? "STOP_HIT" : "TARGET_HIT";
const REASON_TEXT: Record<string, string> = { STOP_HIT: "stop hit", TARGET_HIT: "target hit", TIME_EXIT: "time exit (hold limit)", FLATTEN: "closed at pilot end", NEWS_EXIT: "closed on bearish news" };

async function spyNear(db: Db, ts: string) {
  const r = await db`select spy_price from equity_snapshots where mode='live' and spy_price is not null order by abs(extract(epoch from (ts - ${ts}::timestamptz))) limit 1`;
  return r.length ? Number(r[0].spy_price) : null;
}

/** Pull every Alpaca order since the pilot began, mirror it into `orders`, and move trades through pending → open → closed. */
/** The reason is written before the order fills, so it quotes the limit price. When the fill is known it must say what happened: the limit price in the text becomes the price actually paid. Text without the limit price is left as it is. */
export function reasonAtFill(text: string, limit: number, fill: number): string {
  if (!(limit > 0) || !(fill > 0)) return text;
  const plain = (n: number) => `$${n.toFixed(2)}`, grouped = (n: number) => `$${n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  if (plain(limit) === plain(fill)) return text;
  return text.split(plain(limit)).join(plain(fill)).split(grouped(limit)).join(grouped(fill));
}

export async function syncOrders(db: Db) {
  const a = alpaca(), { start } = PILOT(), { c } = await loadConditions(db);
  const all = await a.orders("all", `${start}T00:00:00Z`);
  const flat: AlpacaOrder[] = all.flatMap((o) => [o, ...(o.legs ?? [])]);
  let opened = 0, closed = 0, cancelled = 0;
  for (const o of flat) {
    const m = /^(ANC-\d{8}-[A-Z.]+)-(E|X|F|N|OCO|T1)$/.exec(o.client_order_id);
    const parent = all.find((p) => p.legs?.some((l) => l.id === o.id));
    const tradeId = m ? m[1] : parent ? /^(ANC-\d{8}-[A-Z.]+)-(?:E|OCO)$/.exec(parent.client_order_id)?.[1] : null; // legs of a re-placed OCO belong to their trade too
    if (!tradeId) continue; // not ours: the auditor flags unexplained orders
    const kind = m ? (m[2] === "E" ? "entry" : m[2] === "OCO" ? "oco" : "exit") : o.type === "stop" ? "stop" : "target";
    await db`insert into orders(alpaca_order_id, client_order_id, trade_id, kind, side, qty, type, limit_price, stop_price, status, filled_qty, filled_avg_price, submitted_at, filled_at, raw, updated_at)
      values (${o.id}, ${o.client_order_id}, ${tradeId}, ${kind}, ${o.side}, ${o.qty}, ${o.type}, ${o.limit_price}, ${o.stop_price}, ${o.status}, ${o.filled_qty}, ${o.filled_avg_price}, ${o.submitted_at}, ${o.filled_at}, ${JSON.stringify(o)}::jsonb, now())
      on conflict (alpaca_order_id) do update set status=excluded.status, filled_qty=excluded.filled_qty, filled_avg_price=excluded.filled_avg_price, filled_at=excluded.filled_at, raw=excluded.raw, updated_at=now()`;
    const t = (await db`select * from trades where id = ${tradeId}`)[0]; if (!t) continue;
    const heldQty = Number(o.filled_qty ?? 0); // a limit order that part-filled and then expired still leaves those shares in the account: they are a position
    if (kind === "entry" && t.status === "pending" && (o.status === "filled" || (["canceled", "expired"].includes(o.status) && heldQty > 0))) {
      o.filled_at = o.filled_at ?? new Date().toISOString();
      const day = etDate(new Date(o.filled_at)), due = etAt(addTradingDays(day, c.max_hold_trading_days), c.timing.time_exit_et);
      await db`update trades set status='open', entry_filled_at=${o.filled_at}, entry_avg_price=${o.filled_avg_price}, qty=${o.filled_qty}, exit_due_at=${due.toISOString()}, reason_text=${reasonAtFill(String(t.reason_text ?? ""), Number(t.entry_limit), Number(o.filled_avg_price))}, updated_at=now() where id=${tradeId}`; opened++;
    } else if (kind === "entry" && ["canceled", "expired", "rejected"].includes(o.status) && t.status === "pending") { // nothing filled
      await db`update trades set status='cancelled', exit_reason_code='ENTRY_NOT_FILLED', updated_at=now() where id=${tradeId}`; cancelled++;
    } else if (kind !== "entry" && o.side === "sell" && o.status === "filled" && t.status === "open") {
      const code = exitReason(o.client_order_id, o), px = Number(o.filled_avg_price), e = Number(t.entry_avg_price);
      const m2 = closeMath({ entry: e, exit: px, qty: Number(t.qty), spyEntry: await spyNear(db, t.entry_filled_at), spyExit: await spyNear(db, o.filled_at!) });
      await db`update trades set status='closed', exit_filled_at=${o.filled_at}, exit_avg_price=${px}, exit_reason_code=${code}, exit_reason_text=${REASON_TEXT[code]}, pnl_usd=${m2.pnl}, return_pct=${m2.ret}, spy_return_pct=${m2.spy}, excess_pct=${m2.excess}, updated_at=now() where id=${tradeId}`;
      await learn(db, t as unknown as { id: string; primary_source_key: string; corroborating_news_ids: string[] | null }, m2.excess); closed++;
    }
  }
  return { orders: flat.length, opened, closed, cancelled };
}

/** Right if the stock beat SPY over the hold, wrong otherwise. Applied the moment the trade closes; each trade counts once. The primary source counts 1, each corroborating source 0.5. */
async function learn(db: Db, t: { id: string; primary_source_key: string; corroborating_news_ids?: string[] | null }, excess: number) {
  const done = await db`select 1 from trust_updates where trade_id = ${t.id} limit 1`; if (done.length) return;
  const others = t.corroborating_news_ids?.length ? (await db`select distinct source_key from news_items where id = any(${t.corroborating_news_ids}::uuid[])`).map((r) => String(r.source_key)).filter((k) => k !== t.primary_source_key) : [];
  for (const [key, w] of [[t.primary_source_key, 1], ...others.map((k) => [k, 0.5] as [string, number])] as [string, number][]) {
    const s = (await db`select alpha, beta from sources where source_key = ${key}`)[0]; if (!s) continue;
    const before = { alpha: Number(s.alpha), beta: Number(s.beta) }, after = update(before, excess, w), tb = trust(before), ta = trust(after);
    await db`update sources set alpha=${after.alpha}, beta=${after.beta}, trust=${ta}, right_count=right_count + ${excess > 0 ? w : 0}, wrong_count=wrong_count + ${excess > 0 ? 0 : w}, muted=${ta < 0.35}, updated_at=now() where source_key=${key}`;
    await db`insert into trust_updates(source_key, trade_id, outcome, weight, excess_pct, trust_before, trust_after) values (${key}, ${t.id}, ${excess > 0 ? "right" : "wrong"}, ${w}, ${excess}, ${tb}, ${ta})`;
    await db`insert into trust_daily(date, source_key, trust) values (${etDate(new Date())}, ${key}, ${ta}) on conflict (date, source_key) do update set trust = excluded.trust`;
  }
}

const ENDED = new Set(["filled", "canceled", "expired", "rejected", "replaced", "done_for_day", "stopped", "suspended"]);
/** Exits that code owns: hold limit reached, pilot-end flatten, lost exit legs. Never waits for a model. */
export async function manageExits(db: Db, now = new Date(), opts: { flatten?: boolean; only?: string } = {}) {
  const a = alpaca();
  const open = await db`select * from trades where mode='live' and status='open'`;
  if (!open.length) return { open: 0 };
  const pos = new Map((await a.positions()).map((p) => [p.symbol, p])), liveOrders = (await a.orders("open")).flatMap((o) => [o, ...(o.legs ?? [])]); // bracket exit legs come nested under their parent
  let sold = 0, replaced = 0, failed = 0;
  for (const t of open) try {
    const sym = String(t.symbol), qty = Number(t.qty), mine = liveOrders.filter((o) => o.symbol === sym && o.side === "sell" && !ENDED.has(o.status));
    if (!pos.has(sym)) continue; // closed at Alpaca; syncOrders books it
    if (opts.only && sym !== opts.only) continue;
    const due = (t.exit_due_at && new Date(t.exit_due_at) <= now) || opts.flatten || !!opts.only;
    if (due) {
      for (const o of mine) await a.cancel(o.id).catch((e) => console.warn("cancel failed", o.id, String(e)));
      await a.sellMarket({ symbol: sym, qty, clientId: `${t.id}-${opts.flatten || opts.only ? "F" : "X"}` }); sold++;
    } else if (!mine.length) {
      await a.oco({ symbol: sym, qty, stop: Number(t.stop_price), target: Number(t.target_price), clientId: `${t.id}-OCO` }).then(() => replaced++).catch((e) => console.error("oco re-place failed", t.id, String(e)));
    }
  } catch (e) { failed++; console.error("exit handling failed, retried next minute", t.id, e); } // e.g. shares still held by a leg that is being cancelled
  return { open: open.length, sold, replaced, failed };
}

/** Portfolio point for the chart and last price per open trade. SPY price is the benchmark. */
export async function snapshot(db: Db) {
  const a = alpaca(), [acct, pos, spy] = await Promise.all([a.account(), a.positions(), a.snapshots(["SPY"])]);
  const ts = new Date(Math.floor(Date.now() / 60000) * 60000).toISOString(), spyPx = spy.SPY?.latestTrade?.p ?? null;
  await db`insert into equity_snapshots(ts, equity, cash, long_value, spy_price, mode) values (${ts}, ${acct.equity}, ${acct.cash}, ${acct.long_market_value}, ${spyPx}, 'live') on conflict (ts) do update set equity=excluded.equity, cash=excluded.cash, long_value=excluded.long_value, spy_price=excluded.spy_price`;
  for (const p of pos) await db`update trades set last_price=${p.current_price}, last_price_at=now() where symbol=${p.symbol} and mode='live' and status='open'`;
  return { equity: Number(acct.equity), positions: pos.length };
}

/** Kill switches (spec 12.1). Each event is stored, shown as a red banner, and mailed to Karthik; the equity floor also closes everything. */
export async function checkKills(db: Db, equity: number) {
  const { c } = await loadConditions(db);
  const prev = await db`select equity from equity_snapshots where ts < (date_trunc('day', now() at time zone 'America/New_York') at time zone 'America/New_York') order by ts desc limit 1`;
  const orders = await db`select status from orders order by coalesce(submitted_at, updated_at) desc limit 3`;
  const active = (await db`select type from kill_events where cleared_at is null`).map((r) => String(r.type)) as KillType[];
  const d = evaluateKill({ equity, prevClose: prev.length ? Number(prev[0].equity) : 100000, dayLossHaltPct: c.risk.day_loss_halt_pct, closeAllEquity: c.risk.pilot_close_all_equity, lastOrderStatuses: orders.map((o) => String(o.status)), active });
  for (const k of d.clear) await db`update kill_events set cleared_at = now() where cleared_at is null and type = ${k}`;
  for (const r of d.raise) {
    await db`insert into kill_events(type, detail) values (${r.type}, ${JSON.stringify({ reason: r.detail })}::jsonb)`;
    if (r.closeAll && process.env.RUN_MODE === "live") await manageExits(db, new Date(), { flatten: true });
    await sendMail(db, { kind: "kill_alert", to: CONSTITUTION.reportAlwaysTo, subject: `Kill switch: ${r.type}`, text: `${r.detail}.\n${r.closeAll ? "All positions are being closed and entries are halted for the pilot. Reply 'resume' from the authorised address to restart.\n" : "New entries are halted.\n"}Dashboard: ${process.env.NEXT_PUBLIC_APP_URL ?? "https://anchorline-news-pilot-project-81d9.vercel.app"}/karthik` });
  }
  return { raised: d.raise.map((r) => r.type), cleared: d.clear };
}
