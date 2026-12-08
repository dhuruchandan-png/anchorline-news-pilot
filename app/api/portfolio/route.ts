import { withErrors } from "@/lib/api";
import { CASH, EQUITY, START, eq, openT, spy } from "@/lib/data";
export const GET = withErrors((req) => {
  const range = new URL(req.url).searchParams.get("range") === "today" ? "today" : "pilot", from = range === "today" ? 26 : 0;
  return { start: START, equity: EQUITY, cash: CASH, positions: openT.map((t) => ({ symbol: t.ticker, weight_pct: +((t.cur * t.qty) / EQUITY * 100).toFixed(2) })), equity_series: eq.slice(from), spy_series: spy.slice(from) };
});
