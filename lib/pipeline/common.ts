import type { sql } from "../db";
import { alpaca } from "../alpaca/client";
import { etAt, etDate, etDow } from "../time";
export type Db = ReturnType<typeof sql>;
export type Cond = { max_position_pct: number; entry_buffer_pct: number; min_cash_pct: number; max_open_positions: number; max_new_trades_per_day: number; max_hold_trading_days: number; trading_paused: boolean; score_threshold: number; score_floor_when_behind: number; min_completed_trades_target: number; allow_short: boolean;
  risk: { stop_pct_min: number; stop_pct_max: number; target_pct_min: number; target_pct_max: number; max_gap_chase_pct: number; day_loss_halt_pct: number; pilot_close_all_equity: number };
  timing: { entry_start_et: string; last_entry_et: string; last_entry_et_final_day: string; time_exit_et: string; flatten_pilot_end_et: string };
  universe: { min_price: number; min_avg_dollar_volume: number; exclude_symbols: string[]; exclude_event_types: string[]; allowed_exchanges: string[] }; sources: { disabled: string[]; trust_overrides: Record<string, number> } };
export const loadConditions = async (db: Db) => { const r = await db`select version, "values" from conditions order by version desc limit 1`; return { version: Number(r[0].version), c: r[0].values as Cond }; };
export const PILOT = () => ({ start: process.env.PILOT_START ?? "2026-12-14", end: process.env.PILOT_END ?? "2026-12-18" });

let assetCache: { day: string; set: Set<string> } | null = null;
/** Tradable US equities on allowed exchanges (Alpaca). Cached per ET day in memory; shortcut: a cold serverless start refetches, fine at this volume. */
export async function validTickers(allowed: string[]) {
  const today = etDate(new Date());
  if (assetCache?.day === today) return assetCache.set;
  const a = await alpaca().assets();
  assetCache = { day: today, set: new Set(a.filter((x) => x.tradable && x.status === "active" && allowed.includes(x.exchange)).map((x) => x.symbol)) };
  return assetCache.set;
}
/** Most recent regular close (16:00 ET on a weekday) at or before `now`. */
export function lastClose(now: Date): Date {
  for (let i = 0; i < 6; i++) { const d = new Date(now.getTime() - i * 864e5), c = etAt(etDate(d), "16:00"); if (etDow(d) <= 5 && c <= now) return c; }
  return now;
}

/** Runs `fn` over `items` with at most `n` at a time. `fn` handles its own errors (a throw here would reject the whole run). */
export async function pool<T>(items: T[], n: number, fn: (x: T) => Promise<void>) {
  let i = 0;
  await Promise.all(Array.from({ length: Math.min(n, items.length) }, async () => { for (;;) { const k = i++; if (k >= items.length) return; await fn(items[k]); } }));
}
