export type Bar = { h: number; l: number; c: number };

/** ATR(n) as a percent of the last close: simple mean of the true range over the last n bars. Null when there are not n+1 bars. */
export function atrPct(bars: Bar[], n = 14): number | null {
  if (bars.length < n + 1) return null;
  const tail = bars.slice(-(n + 1)), tr = tail.slice(1).map((b, i) => Math.max(b.h - b.l, Math.abs(b.h - tail[i].c), Math.abs(b.l - tail[i].c)));
  const last = tail[tail.length - 1].c;
  return last > 0 ? +((tr.reduce((s, x) => s + x, 0) / n / last) * 100).toFixed(2) : null;
}

type Band = { stop_pct_min: number; stop_pct_max: number; target_pct_min: number; target_pct_max: number };
const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));

/** stop = clamp(1.5 × ATR%, min, max); target = clamp(2.5 × ATR%, min, max); bands come from the stored conditions. Without ATR, the middle of each band. */
export function stopTarget(atr: number | null, r: Band) {
  const mid = (a: number, b: number) => (a + b) / 2;
  return { stopPct: atr == null ? mid(r.stop_pct_min, r.stop_pct_max) : clamp(1.5 * atr, r.stop_pct_min, r.stop_pct_max), targetPct: atr == null ? mid(r.target_pct_min, r.target_pct_max) : clamp(2.5 * atr, r.target_pct_min, r.target_pct_max) };
}
