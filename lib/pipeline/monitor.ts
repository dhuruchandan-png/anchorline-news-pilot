import { alpaca, type AlpacaOrder } from "../alpaca/client";
import { fromPrior, trust, update } from "../engine/learning";
import { addTradingDays, etAt, etDate } from "../time";
import { PILOT, loadConditions, type Db } from "./common";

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
export async function syncOrders(db: Db) {
  const a = alpaca(), { start } = PILOT(), { c } = await loadConditions(db), { end } = PILOT();
  const all = await a.orders("all", `${start}T00:00:00Z`);
  const flat: AlpacaOrder[] = all.flatMap((o) => [o, ...(o.legs ?? [])]);
  let opened = 0, closed = 0, cancelled = 0;
  for (const o of flat) {
    const m = /^(ANC-\d{8}-[A-Z.]+)-(E|X|F|N|OCO|T1)$/.exec(o.client_order_id);
    const parent = all.find((p) => p.legs?.some((l) => l.id === o.id));
    const tradeId = m ? m[1] : parent ? /^(ANC-\d{8}-[A-Z.]+)-E$/.exec(parent.client_order_id)?.[1] : null;
    if (!tradeId) continue; // not ours: the auditor flags unexplained orders
    const kind = m ? (m[2] === "E" ? "entry" : m[2] === "OCO" ? "oco" : "exit") : o.type === "stop" ? "stop" : "target";
    await db`insert into orders(alpaca_order_id, client_order_id, trade_id, kind, side, qty, type, limit_price, stop_price, status, filled_qty, filled_avg_price, submitted_at, filled_at, raw, updated_at)
      values (${o.id}, ${o.client_order_id}, ${tradeId}, ${kind}, ${o.side}, ${o.qty}, ${o.type}, ${o.limit_price}, ${o.stop_price}, ${o.status}, ${o.filled_qty}, ${o.filled_avg_price}, ${o.submitted_at}, ${o.filled_at}, ${JSON.stringify(o)}::jsonb, now())
      on conflict (alpaca_order_id) do update set status=excluded.status, filled_qty=excluded.filled_qty, filled_avg_price=excluded.filled_avg_price, filled_at=excluded.filled_at, raw=excluded.raw, updated_at=now()`;
    const t = (await db`select * from trades where id = ${tradeId}`)[0]; if (!t) continue;
    if (kind === "entry" && o.status === "filled" && t.status === "pending") {
      const day = etDate(new Date(o.filled_at!)), due = etAt(addTradingDays(day, c.max_hold_trading_days), c.timing.time_exit_et);
      await db`update trades set status='open', entry_filled_at=${o.filled_at}, entry_avg_price=${o.filled_avg_price}, qty=${o.filled_qty}, exit_due_at=${due.toISOString()}, updated_at=now() where id=${tradeId}`; opened++;
    } else if (kind === "entry" && ["canceled", "expired", "rejected"].includes(o.status) && t.status === "pending") {
      await db`update trades set status='cancelled', exit_reason_code='ENTRY_NOT_FILLED', updated_at=now() where id=${tradeId}`; cancelled++;
    } else if (kind !== "entry" && o.side === "sell" && o.status === "filled" && t.status === "open") {
      const code = exitReason(o.client_order_id, o), px = Number(o.filled_avg_price), e = Number(t.entry_avg_price);
      const m2 = closeMath({ entry: e, exit: px, qty: Number(t.qty), spyEntry: await spyNear(db, t.entry_filled_at), spyExit: await spyNear(db, o.filled_at!) });
      await db`update trades set status='closed', exit_filled_at=${o.filled_at}, exit_avg_price=${px}, exit_reason_code=${code}, exit_reason_text=${REASON_TEXT[code]}, pnl_usd=${m2.pnl}, return_pct=${m2.ret}, spy_return_pct=${m2.spy}, excess_pct=${m2.excess}, updated_at=now() where id=${tradeId}`;
      await learn(db, t as unknown as { id: string; primary_source_key: string }, m2.excess); closed++;
    }
  }
  void end;
  return { orders: flat.length, opened, closed, cancelled };
}

/** Right if the stock beat SPY over the hold, wrong otherwise. Applied the moment the trade closes; each trade counts once. */
async function learn(db: Db, t: { id: string; primary_source_key: string }, excess: number) {
  const done = await db`select 1 from trust_updates where trade_id = ${t.id} limit 1`; if (done.length) return;
  const s = (await db`select alpha, beta from sources where source_key = ${t.primary_source_key}`)[0]; if (!s) return;
  const before = { alpha: Number(s.alpha), beta: Number(s.beta) }, after = update(before, excess, 1), tb = trust(before), ta = trust(after);
  await db`update sources set alpha=${after.alpha}, beta=${after.beta}, trust=${ta}, right_count=right_count + ${excess > 0 ? 1 : 0}, wrong_count=wrong_count + ${excess > 0 ? 0 : 1}, muted=${ta < 0.35}, updated_at=now() where source_key=${t.primary_source_key}`;
  await db`insert into trust_updates(source_key, trade_id, outcome, weight, excess_pct, trust_before, trust_after) values (${t.primary_source_key}, ${t.id}, ${excess > 0 ? "right" : "wrong"}, 1, ${excess}, ${tb}, ${ta})`;
  await db`insert into trust_daily(date, source_key, trust) values (${etDate(new Date())}, ${t.primary_source_key}, ${ta}) on conflict (date, source_key) do update set trust = excluded.trust`;
}
void fromPrior;

/** Exits that code owns: hold limit reached, pilot-end flatten, lost exit legs. Never waits for a model. */
export async function manageExits(db: Db, now = new Date(), opts: { flatten?: boolean } = {}) {
  const a = alpaca(), { c } = await loadConditions(db);
  const open = await db`select * from trades where mode='live' and status='open'`;
  if (!open.length) return { open: 0 };
  const pos = new Map((await a.positions()).map((p) => [p.symbol, p])), liveOrders = await a.orders("open");
  let sold = 0, replaced = 0;
  for (const t of open) {
    const sym = String(t.symbol), qty = Number(t.qty), mine = liveOrders.filter((o) => o.symbol === sym && o.side === "sell");
    if (!pos.has(sym)) continue; // closed at Alpaca; syncOrders books it
    const due = (t.exit_due_at && new Date(t.exit_due_at) <= now) || opts.flatten;
    if (due) {
      for (const o of mine) await a.cancel(o.id).catch((e) => console.warn("cancel failed", o.id, String(e)));
      await a.sellMarket({ symbol: sym, qty, clientId: `${t.id}-${opts.flatten ? "F" : "X"}` }); sold++;
    } else if (!mine.length) {
      await a.oco({ symbol: sym, qty, stop: Number(t.stop_price), target: Number(t.target_price), clientId: `${t.id}-OCO` }).then(() => replaced++).catch((e) => console.error("oco re-place failed", t.id, String(e)));
    }
  }
  void c;
  return { open: open.length, sold, replaced };
}

/** Portfolio point for the chart and last price per open trade. SPY price is the benchmark. */
export async function snapshot(db: Db) {
  const a = alpaca(), [acct, pos, spy] = await Promise.all([a.account(), a.positions(), a.snapshots(["SPY"])]);
  const ts = new Date(Math.floor(Date.now() / 60000) * 60000).toISOString(), spyPx = spy.SPY?.latestTrade?.p ?? null;
  await db`insert into equity_snapshots(ts, equity, cash, long_value, spy_price, mode) values (${ts}, ${acct.equity}, ${acct.cash}, ${acct.long_market_value}, ${spyPx}, 'live') on conflict (ts) do update set equity=excluded.equity, cash=excluded.cash, long_value=excluded.long_value, spy_price=excluded.spy_price`;
  for (const p of pos) await db`update trades set last_price=${p.current_price}, last_price_at=now() where symbol=${p.symbol} and mode='live' and status='open'`;
  return { equity: Number(acct.equity), positions: pos.length };
}
