import { withErrors } from "@/lib/api";
import { getPilot } from "@/lib/getPilot";
import { derive } from "@/lib/pilot";
export const dynamic = "force-dynamic";
export const GET = withErrors(async (req) => {
  const p = await getPilot(), from = new URL(req.url).searchParams.get("range") === "today" ? p.todayFrom : 0, d = derive(p);
  return { start: p.START, equity: p.EQUITY, cash: p.CASH, positions: d.openT.map((t) => ({ symbol: t.ticker, weight_pct: +((t.cur * t.qty) / p.EQUITY * 100).toFixed(2) })), equity_series: p.eq.slice(from), spy_series: p.spy.slice(from) };
});
