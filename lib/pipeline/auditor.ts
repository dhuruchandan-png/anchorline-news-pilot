import { alpaca } from "../alpaca/client";
import { loadConditions, type Db } from "./common";
import { syncOrders } from "./monitor";

export type AuditIn = { equity: number; cash: number; multiplier: number; cap: number; floorPct: number; positions: { symbol: string; marketValue: number }[]; dbOpen: string[]; overdue: string[]; unexplained: string[]; badLinks: number; cited: number };
/** Pure: every check the independent auditor makes. Inputs come from Alpaca, not from the app's own bookkeeping. */
export function auditChecks(i: AuditIn): { name: string; ok: boolean; summary: string }[] {
  const big = i.positions.reduce((m, p) => Math.max(m, (p.marketValue / i.equity) * 100), 0), alp = i.positions.map((p) => p.symbol).sort().join(","), db = [...i.dbOpen].sort().join(",");
  return [
    { name: "largest_position", ok: big <= i.cap + 1e-9, summary: `${big.toFixed(1)}% ≤ cap ${i.cap}%` },
    { name: "cash", ok: i.cash >= 0 && i.cash >= (i.floorPct / 100) * i.equity - 1e-6, summary: `cash $${Math.round(i.cash)} (floor ${i.floorPct}%)` },
    { name: "margin_multiplier", ok: i.multiplier === 1, summary: `multiplier ${i.multiplier}` },
    { name: "overdue_positions", ok: i.overdue.length === 0, summary: i.overdue.length ? `overdue: ${i.overdue.join(", ")}` : "none overdue" },
    { name: "unexplained_orders", ok: i.unexplained.length === 0, summary: `unexplained orders: ${i.unexplained.length}` },
    { name: "positions_match", ok: alp === db, summary: `Alpaca ${i.positions.length} vs app ${i.dbOpen.length}` },
    { name: "news_links", ok: i.badLinks === 0, summary: `${i.cited - i.badLinks} of ${i.cited} cited links open` },
  ];
}

export async function audit(db: Db, now = new Date()) {
  await syncOrders(db).catch((e) => console.error("sync before audit failed", e)); // book fills first, so a fill from the last seconds is not read as a mismatch
  const a = alpaca(), { c } = await loadConditions(db), [acct, pos, orders] = await Promise.all([a.account(), a.positions(), a.orders("all", new Date(now.getTime() - 7 * 864e5).toISOString())]);
  const trades = await db`select t.id, t.symbol, t.status, t.exit_due_at, t.reason_text, i.link_ok, i.url from trades t left join news_items i on i.id = t.news_id where t.mode='live' and t.status in ('open','pending','closed')`;
  const explained = new Set(trades.filter((t) => t.reason_text && t.url).map((t) => String(t.id)));
  const unexplained = orders.filter((o) => !explained.has(/^(ANC-\d{8}-[A-Z.]+)-/.exec(o.client_order_id)?.[1] ?? "")).map((o) => o.client_order_id || o.id);
  const res = auditChecks({
    equity: Number(acct.equity), cash: Number(acct.cash), multiplier: Number(acct.multiplier), cap: c.max_position_pct, floorPct: c.min_cash_pct,
    positions: pos.map((p) => ({ symbol: p.symbol, marketValue: Number(p.market_value) })), dbOpen: trades.filter((t) => t.status === "open" || (t.status === "pending" && pos.some((p) => p.symbol === t.symbol))).map((t) => String(t.symbol)),
    overdue: trades.filter((t) => t.status === "open" && t.exit_due_at && new Date(t.exit_due_at).getTime() + 30 * 60000 < now.getTime()).map((t) => String(t.symbol)),
    unexplained, badLinks: trades.filter((t) => t.link_ok === false).length, cited: trades.length,
  });
  for (const r of res) await db`insert into audit_checks(check_name, ok, detail) values (${r.name}, ${r.ok}, ${JSON.stringify({ summary: r.summary })}::jsonb)`;
  const bad = res.filter((r) => !r.ok);
  // A failed check halts new entries until a person or the next clean audit clears it (kill switch, type recorded).
  if (bad.length && !(await db`select 1 from kill_events where cleared_at is null and type='audit_breach'`).length) await db`insert into kill_events(type, detail) values ('audit_breach', ${JSON.stringify(bad)}::jsonb)`;
  if (!bad.length) await db`update kill_events set cleared_at = now() where cleared_at is null and type='audit_breach'`;
  return { checks: res.length, failing: bad.map((b) => b.name) };
}
