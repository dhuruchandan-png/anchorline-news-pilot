import { hasDb, readWithTimeout, sql } from "./db";
import { tradeIdOf } from "./pilot";

export type Unfilled = { id: string; symbol: string; company: string; status: string; qty: number; limit: number; stop: number; target: number; reason: string; why: string | null; url: string | null; headline: string | null };

/** An order that never became a position (still waiting for its limit price, expired unfilled, or rejected) has no trade page in the pilot data, but its client_order_id must still lead somewhere. */
export async function findUnfilled(key: string): Promise<Unfilled | null> {
  if (!hasDb()) return null;
  const k = key.trim(), id = tradeIdOf(k), db = sql();
  const [r] = await readWithTimeout(() => db`select t.id, t.symbol, t.company, t.status, t.qty, t.entry_limit, t.stop_price, t.target_price, t.reason_text, t.exit_reason_code, n.url, n.headline
    from trades t left join news_items n on n.id = t.news_id
    where t.mode='live' and t.status in ('pending','cancelled','rejected') and (t.id = ${id} or exists (select 1 from orders o where o.trade_id = t.id and lower(o.client_order_id) = lower(${k}))) limit 1`);
  return r ? { id: String(r.id), symbol: String(r.symbol), company: String(r.company ?? ""), status: String(r.status), qty: Number(r.qty), limit: Number(r.entry_limit), stop: Number(r.stop_price), target: Number(r.target_price), reason: String(r.reason_text ?? ""), why: r.exit_reason_code ? String(r.exit_reason_code) : null, url: r.url ? String(r.url) : null, headline: r.headline ? String(r.headline) : null } : null;
}
export const unfilledNote = (u: Pick<Unfilled, "status">) => u.status === "pending" ? "The buy order is placed and waiting for the stock to reach its limit price. No position is open yet."
  : u.status === "rejected" ? "Alpaca rejected this order, so no position was opened." : "The buy order was not filled (it expired or was cancelled), so no position was opened and nothing was bought.";
