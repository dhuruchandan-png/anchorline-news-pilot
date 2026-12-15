export type Conditions = {
  max_position_pct: number; entry_buffer_pct: number; min_cash_pct: number;
  max_open_positions: number; max_new_trades_per_day: number; trading_paused: boolean;
  universe: { min_price: number; min_avg_dollar_volume: number; exclude_symbols: string[] };
};
export type Plan = { symbol: string; qty: number; limitPrice: number; avgDollarVolume: number; linkOk: boolean; quotes: number; reasonOk: boolean };
export type Account = { equity: number; cash: number };
export type RiskInput = {
  plan: Plan; account: Account; positions: { symbol: string; marketValue: number }[];
  openBuyNotional: number; newToday: number; c: Conditions; killActive: boolean; inEntryWindow: boolean; dry: boolean;
};
export type Check = { name: string; ok: boolean; value: number | string; limit: number | string };

export function checkEntry(r: RiskInput) {
  const { plan: p, account: a, c } = r;
  const notional = p.qty * p.limitPrice;
  const held = r.positions.filter((x) => x.symbol === p.symbol).reduce((s, x) => s + x.marketValue, 0);
  const entryMax = c.max_position_pct - c.entry_buffer_pct;
  const cashAfter = a.cash - r.openBuyNotional - notional;
  const checks: Check[] = [
    { name: "sane_numbers", ok: Number.isInteger(p.qty) && p.qty >= 1 && Number.isFinite(p.limitPrice) && p.limitPrice > 0 && Number.isFinite(a.equity) && a.equity > 0 && Number.isFinite(a.cash), value: `${p.qty} @ ${p.limitPrice}`, limit: "whole shares, positive finite prices" }, // bad data from an outside service must never become an order
    { name: "not_paused_no_kill", ok: !c.trading_paused && !r.killActive, value: String(c.trading_paused || r.killActive), limit: "false" },
    { name: "entry_window", ok: r.inEntryWindow, value: String(r.inEntryWindow), limit: "true" },
    { name: "entry_weight", ok: (notional / a.equity) * 100 <= entryMax + 1e-9, value: +((notional / a.equity) * 100).toFixed(2), limit: entryMax },
    { name: "symbol_cap", ok: ((held + notional) / a.equity) * 100 <= c.max_position_pct + 1e-9, value: +(((held + notional) / a.equity) * 100).toFixed(2), limit: c.max_position_pct },
    { name: "cash_floor", ok: cashAfter >= 0 && cashAfter >= (c.min_cash_pct / 100) * a.equity, value: Math.round(cashAfter), limit: Math.round((c.min_cash_pct / 100) * a.equity) },
    { name: "max_open", ok: r.positions.length < c.max_open_positions, value: r.positions.length, limit: c.max_open_positions },
    { name: "max_per_day", ok: r.newToday < c.max_new_trades_per_day, value: r.newToday, limit: c.max_new_trades_per_day },
    { name: "universe", ok: p.limitPrice >= c.universe.min_price && p.avgDollarVolume >= c.universe.min_avg_dollar_volume && !c.universe.exclude_symbols.includes(p.symbol), value: p.limitPrice, limit: c.universe.min_price },
    { name: "evidence", ok: p.linkOk && p.quotes >= 1 && p.reasonOk, value: `${p.quotes} quotes`, limit: "link+quote+reason" },
    { name: "not_dry", ok: !r.dry, value: String(r.dry), limit: "false" },
  ];
  return { ok: checks.every((k) => k.ok), checks };
}
