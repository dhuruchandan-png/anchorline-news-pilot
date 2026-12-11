import { describe, it, expect } from "vitest";
import fc from "fast-check";
import { freshness, score, behindPace, isMuted } from "../lib/engine/score";
import { weightTier, sizeEntry } from "../lib/engine/size";
import { fromPrior, trust, update } from "../lib/engine/learning";
import { numbersOk } from "../lib/engine/numbers";
import { quoteInText } from "../lib/engine/quotes";
import { checkEntry, type Conditions } from "../lib/engine/risk";
import { applyChanges } from "../lib/conditions/apply";
import { assertPaper } from "../lib/constitution";

const C: Conditions = { max_position_pct: 10, entry_buffer_pct: 1.5, min_cash_pct: 5, max_open_positions: 12, max_new_trades_per_day: 8, trading_paused: false, universe: { min_price: 5, min_avg_dollar_volume: 2e7, exclude_symbols: [] } };

describe("score", () => {
  it("freshness bands", () => { expect([freshness(-1), freshness(10), freshness(48), freshness(100)]).toEqual([1, 0.8, 0.5, 0]); });
  it("caps at 1", () => expect(score({ materiality: 5, confidence: 1, trust: 0.9, freshness: 1 })).toBe(1));
  it("formula", () => expect(score({ materiality: 4, confidence: 0.9, trust: 0.5, freshness: 1 })).toBeCloseTo(0.72));
  it("muted below 0.35", () => { expect(isMuted(0.333)).toBe(true); expect(isMuted(0.35)).toBe(false); });
  it("pace", () => {
    expect(behindPace({ completed: 9, open: 5, target: 20, remainingSessions: 2 })).toBe(false);
    expect(behindPace({ completed: 2, open: 1, target: 20, remainingSessions: 3 })).toBe(true);
  });
});
describe("size", () => {
  it("tiers", () => { expect([0.85, 0.75, 0.65].map((s) => weightTier(s, false))).toEqual([1, 0.75, 0.6]); expect(weightTier(0.55, false)).toBeNull(); expect(weightTier(0.55, true)).toBe(0.35); });
  it("halves on gap, skips qty<1", () => {
    expect(sizeEntry({ score: 0.9, behind: false, equity: 100000, limitPrice: 100, entryMaxPct: 8.5, gapPct: 0 }).qty).toBe(85);
    expect(sizeEntry({ score: 0.9, behind: false, equity: 100000, limitPrice: 100, entryMaxPct: 8.5, gapPct: 7 }).qty).toBe(42);
    expect(sizeEntry({ score: 0.9, behind: false, equity: 1000, limitPrice: 500, entryMaxPct: 8.5, gapPct: 0 }).reason).toBe("SIZE_TOO_SMALL");
  });
});
describe("learning", () => {
  it("prior 0.40 + 2 wrong → 4/12 muted", () => {
    let t = fromPrior(0.4); t = update(t, -1); t = update(t, -2);
    expect(trust(t)).toBeCloseTo(4 / 12); expect(isMuted(trust(t))).toBe(true);
  });
  it("corroborator counts half", () => expect(trust(update(fromPrior(0.5), 1, 0.5))).toBeCloseTo(5.5 / 10.5));
});
describe("numbers & quotes", () => {
  it("accepts formatting and 1-dp rounding", () => { expect(numbersOk("Bought 190 at $42.10 (8.5%)", "qty 190 price 42.1 weight 8.46")).toBe(true); expect(numbersOk("Bought 1,900 at $42", "qty 190 price 42.1")).toBe(false); });
  it("invented number fails", () => expect(numbersOk("up 12%", "up 8%")).toBe(false));
  it("quote normalisation", () => { expect(quoteInText("FDA  approved\nthe drug", "Today the fda approved the drug.")).toBe(true); expect(quoteInText("x", "abc")).toBe(false); expect(quoteInText("", "abc")).toBe(false); });
});
describe("risk", () => {
  const base = { plan: { symbol: "AAA", qty: 80, limitPrice: 100, avgDollarVolume: 5e7, linkOk: true, quotes: 1, reasonOk: true }, account: { equity: 100000, cash: 60000 }, positions: [], openBuyNotional: 0, newToday: 0, c: C, killActive: false, inEntryWindow: true, dry: false };
  it("passes a normal entry", () => expect(checkEntry(base).ok).toBe(true));
  it("blocks over entry max", () => expect(checkEntry({ ...base, plan: { ...base.plan, qty: 90 } }).ok).toBe(false));
  it("blocks cash floor counting open orders", () => expect(checkEntry({ ...base, account: { equity: 100000, cash: 12000 }, openBuyNotional: 1000 }).ok).toBe(false));
  it("blocks paused / window / dry / no link", () => {
    expect(checkEntry({ ...base, c: { ...C, trading_paused: true } }).ok).toBe(false);
    expect(checkEntry({ ...base, inEntryWindow: false }).ok).toBe(false);
    expect(checkEntry({ ...base, dry: true }).ok).toBe(false);
    expect(checkEntry({ ...base, plan: { ...base.plan, linkOk: false } }).ok).toBe(false);
  });
  it("property: an accepted entry never breaks the cap or the cash floor", () => {
    fc.assert(fc.property(fc.integer({ min: 1, max: 500 }), fc.integer({ min: 5, max: 900 }), fc.integer({ min: 0, max: 100000 }), (qty, px, cash) => {
      const r = checkEntry({ ...base, plan: { ...base.plan, qty, limitPrice: px }, account: { equity: 100000, cash } });
      if (!r.ok) return true;
      return (qty * px) / 100000 <= 0.085 + 1e-9 && cash - qty * px >= 5000 - 1e-6;
    }), { numRuns: 2000 });
  });
});
describe("conditions", () => {
  const cur = { max_position_pct: 10, min_cash_pct: 5, max_hold_trading_days: 3, max_open_positions: 12, max_new_trades_per_day: 8, trading_paused: false };
  it("verified tightening applies", () => expect(applyChanges(cur, [{ field: "max_position_pct", op: "set", value: 8 }], "verified").values.max_position_pct).toBe(8));
  it("all-in is clamped to the constitution ceiling", () => expect(applyChanges(cur, [{ field: "max_position_pct", op: "set", value: 100 }], "verified").values.max_position_pct).toBe(25));
  it("unverified loosening is held, tightening applied", () => {
    expect(applyChanges(cur, [{ field: "max_position_pct", op: "set", value: 20 }], "from_matches_unverified").held).toHaveLength(1);
    expect(applyChanges(cur, [{ field: "min_cash_pct", op: "set", value: 10 }], "from_matches_unverified").values.min_cash_pct).toBe(10);
  });
  it("unknown sender applies nothing; resume needs verified", () => {
    expect(applyChanges(cur, [{ field: "max_position_pct", op: "set", value: 1 }], "other").values).toEqual(cur);
    expect(applyChanges({ ...cur, trading_paused: true }, [{ field: "trading_paused", op: "set", value: false }], "from_matches_unverified").values.trading_paused).toBe(true);
  });
  it("property: unknown sender never changes anything", () => {
    fc.assert(fc.property(fc.integer({ min: -50, max: 500 }), (v) => JSON.stringify(applyChanges(cur, [{ field: "max_position_pct", op: "set", value: v }], "other").values) === JSON.stringify(cur)), { numRuns: 500 });
  });
  it("refuses a non-paper URL", () => { expect(() => assertPaper("https://api.alpaca.markets")).toThrow(); expect(() => assertPaper("https://paper-api.alpaca.markets/")).not.toThrow(); });
});

import { pool } from "../lib/pipeline/common";
describe("pool", () => {
  it("runs everything, never more than n at once", async () => {
    let live = 0, peak = 0, done = 0;
    await pool(Array.from({ length: 25 }, (_, i) => i), 4, async () => { live++; peak = Math.max(peak, live); await new Promise((r) => setTimeout(r, 2)); live--; done++; });
    expect(done).toBe(25); expect(peak).toBeLessThanOrEqual(4);
  });
});
