import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { evaluateKill, type KillType } from "../lib/engine/kill";
import { freshness, isMuted, pickCorroborators, score, threshold } from "../lib/engine/score";
import { sizeEntry, weightTier } from "../lib/engine/size";
import { fromPrior, trust, update } from "../lib/engine/learning";
import { atrPct, stopTarget } from "../lib/engine/exits";
import { checkEntry } from "../lib/engine/risk";
import { addTradingDays } from "../lib/time";

const base = { equity: 100000, prevClose: 100000, dayLossHaltPct: 3, closeAllEquity: 90000, lastOrderStatuses: [] as string[], active: [] as KillType[] };

describe("kill switches at the exact boundary", () => {
  it("equity exactly 3% below the previous close does not halt, one cent below does", () => {
    expect(evaluateKill({ ...base, equity: 97000 }).raise).toEqual([]);
    expect(evaluateKill({ ...base, equity: 96999.99 }).raise.map((r) => r.type)).toEqual(["day_loss"]);
  });
  it("equity exactly at the close-all line does not fire, one cent below closes everything", () => {
    expect(evaluateKill({ ...base, equity: 90000, prevClose: 90000 }).raise).toEqual([]);
    const r = evaluateKill({ ...base, equity: 89999.99 }).raise.find((x) => x.type === "equity_floor");
    expect(r?.closeAll).toBe(true);
  });
  it("a kill that is already active is not raised twice, and day loss clears on recovery", () => {
    expect(evaluateKill({ ...base, equity: 96000, active: ["day_loss"] }).raise).toEqual([]);
    expect(evaluateKill({ ...base, equity: 99000, active: ["day_loss"] }).clear).toEqual(["day_loss"]);
  });
  it("the equity floor never clears by itself, even when equity recovers", () => expect(evaluateKill({ ...base, equity: 120000, active: ["equity_floor"] }).clear).toEqual([]));
  it("three rejections in a row stop entries; two, or a fill in between, do not", () => {
    expect(evaluateKill({ ...base, lastOrderStatuses: ["rejected", "rejected", "rejected"] }).raise.map((r) => r.type)).toEqual(["order_rejections"]);
    expect(evaluateKill({ ...base, lastOrderStatuses: ["rejected", "rejected"] }).raise).toEqual([]);
    expect(evaluateKill({ ...base, lastOrderStatuses: ["rejected", "filled", "rejected"] }).raise).toEqual([]);
    expect(evaluateKill({ ...base, lastOrderStatuses: ["filled"], active: ["order_rejections"] }).clear).toEqual(["order_rejections"]);
  });
  it("a crash to zero fires both the day-loss and the close-all kill in one pass", () => expect(evaluateKill({ ...base, equity: 0 }).raise.map((r) => r.type).sort()).toEqual(["day_loss", "equity_floor"]));
  it("property: below the close-all line the decision always includes closeAll unless already active", () => fc.assert(fc.property(fc.double({ min: 0, max: 89999, noNaN: true }), (equity) => evaluateKill({ ...base, equity }).raise.some((r) => r.closeAll)), { numRuns: 500 }));
});

describe("score and size at the edges", () => {
  it.each([[0.8, 1], [0.7999, 0.75], [0.7, 0.75], [0.6999, 0.6], [0.62, 0.6], [0.6199, null], [0.5, null], [0, null], [1, 1], [5, 1]])("score %s, on pace -> %s", (s, want) => expect(weightTier(s, false)).toBe(want));
  it.each([[0.6199, 0.35], [0.5, 0.35], [0.4999, null]])("score %s, behind pace -> %s", (s, want) => expect(weightTier(s, true)).toBe(want));
  it("the floor applies only when behind pace", () => { const c = { score_threshold: 0.62, score_floor_when_behind: 0.5 }; expect(threshold(c, false)).toBe(0.62); expect(threshold(c, true)).toBe(0.5); });
  it("score is always within 0..1 for inputs the guards allow, and rises with each input", () => fc.assert(fc.property(fc.integer({ min: 1, max: 5 }), fc.double({ min: 0, max: 1, noNaN: true }), fc.double({ min: 0, max: 1, noNaN: true }), fc.constantFrom(0, 0.5, 0.8, 1), (m, c, t, f) => {
    const s = score({ materiality: m, confidence: c, trust: t, freshness: f });
    return s >= 0 && s <= 1 && score({ materiality: Math.min(5, m + 1), confidence: c, trust: t, freshness: f }) >= s - 1e-12 && score({ materiality: m, confidence: c, trust: t, freshness: 0 }) === 0;
  }), { numRuns: 2000 }));
  it("an item more than 72 hours old scores zero whatever else is true", () => expect(score({ materiality: 5, confidence: 1, trust: 1, freshness: freshness(73) })).toBe(0));
  it("NaN never passes any threshold", () => { const s = score({ materiality: NaN, confidence: 1, trust: 1, freshness: 1 }); expect(s >= 0.5).toBe(false); expect(weightTier(s, true)).toBeNull(); });
  it("a bad price can never size a trade: zero, negative, NaN, Infinity", () => { for (const limitPrice of [0, -5, NaN, Infinity, -Infinity, 1e-300]) { const r = sizeEntry({ score: 0.9, behind: false, equity: 1e5, limitPrice, entryMaxPct: 8.5, gapPct: 0 }); expect(Number.isFinite(r.qty) && r.qty >= 0 && (r.qty === 0 || (r.qty * limitPrice) / 1e5 <= 0.085 + 1e-9)).toBe(true); } });
  it("a bad equity can never size a trade: zero, negative, NaN, Infinity", () => { for (const equity of [0, -1, NaN, Infinity]) { const r = sizeEntry({ score: 0.9, behind: false, equity, limitPrice: 10, entryMaxPct: 8.5, gapPct: 0 }); expect(Number.isFinite(r.qty) && r.qty >= 0).toBe(true); } });
  it("risk refuses a non-finite or non-positive quantity or price", () => {
    const C = { max_position_pct: 10, entry_buffer_pct: 1.5, min_cash_pct: 5, max_open_positions: 12, max_new_trades_per_day: 8, trading_paused: false, universe: { min_price: 5, min_avg_dollar_volume: 2e7, exclude_symbols: [] as string[] } };
    for (const [qty, limitPrice] of [[NaN, 10], [Infinity, 10], [0, 10], [-3, 10], [5, NaN], [5, 0], [5, -10], [5, Infinity]]) expect(checkEntry({ plan: { symbol: "AAA", qty, limitPrice, avgDollarVolume: 1e9, linkOk: true, quotes: 1, reasonOk: true }, account: { equity: 1e5, cash: 9e4 }, positions: [], openBuyNotional: 0, newToday: 0, c: C, killActive: false, inEntryWindow: true, dry: false }).ok).toBe(false);
  });
});

describe("source learning", () => {
  it("trust stays strictly between 0 and 1 and a source that keeps being wrong is muted", () => fc.assert(fc.property(fc.double({ min: 0.05, max: 0.95, noNaN: true }), fc.array(fc.tuple(fc.double({ min: -20, max: 20, noNaN: true }), fc.constantFrom(0.5, 1)), { maxLength: 200 }), (prior, results) => {
    let t = fromPrior(prior); for (const [x, w] of results) { t = update(t, x, w); const v = trust(t); if (!(v > 0 && v < 1)) return false; } return true;
  }), { numRuns: 500 }));
  it("ten straight losses mute a 0.5 source; ten straight wins keep it far from muted", () => { let a = fromPrior(0.5), b = fromPrior(0.5); for (let i = 0; i < 10; i++) { a = update(a, -1); b = update(b, 1); } expect(isMuted(trust(a))).toBe(true); expect(isMuted(trust(b))).toBe(false); });
  it("an exactly flat trade (0 excess) counts as a miss, never as a win", () => expect(trust(update(fromPrior(0.5), 0))).toBeLessThan(0.5));
  it("a source never corroborates itself, and a muted one does not corroborate", () => expect(pickCorroborators([{ id: "1", source_key: "a" }, { id: "2", source_key: "b" }, { id: "3", source_key: "c" }], "a", (k) => (k === "b" ? 0.2 : 0.6), 0.5)).toEqual(["3"]));
});

describe("stops, targets and the calendar", () => {
  const band = { stop_pct_min: 3, stop_pct_max: 8, target_pct_min: 5, target_pct_max: 15 };
  it("stop and target always stay inside the bands, whatever the volatility", () => fc.assert(fc.property(fc.option(fc.double({ min: 0, max: 500, noNaN: true }), { nil: null }), (atr) => { const r = stopTarget(atr, band); return r.stopPct >= 3 && r.stopPct <= 8 && r.targetPct >= 5 && r.targetPct <= 15; }), { numRuns: 1000 }));
  it("no ATR means the middle of each band", () => expect(stopTarget(null, band)).toEqual({ stopPct: 5.5, targetPct: 10 }));
  it("ATR needs 15 bars, and a zero or negative last close gives no answer", () => {
    const bars = (n: number, c = 10) => Array.from({ length: n }, () => ({ h: c * 1.02, l: c * 0.98, c }));
    expect(atrPct(bars(14))).toBeNull(); expect(atrPct(bars(15))).not.toBeNull(); expect(atrPct(bars(15, 0))).toBeNull(); expect(atrPct(bars(15, -3))).toBeNull(); expect(atrPct([])).toBeNull();
  });
  it("three trading days from Wednesday is Friday; from Thursday is Monday; from Friday is Tuesday", () => { expect(addTradingDays("2026-12-16", 3)).toBe("2026-12-18"); expect(addTradingDays("2026-12-17", 3)).toBe("2026-12-21"); expect(addTradingDays("2026-12-18", 3)).toBe("2026-12-22"); });
  it("a holiday is skipped (Christmas 25 Dec falls on a Friday)", () => expect(addTradingDays("2026-12-24", 2, ["2026-12-25"])).toBe("2026-12-28"));
  it("day 1 is the entry day itself, and the answer is never a weekend or a holiday", () => { expect(addTradingDays("2026-12-14", 1)).toBe("2026-12-14"); fc.assert(fc.property(fc.integer({ min: 0, max: 400 }), fc.integer({ min: 1, max: 10 }), (offset, n) => { const d = new Date(Date.UTC(2026, 11, 14) + offset * 864e5); if ([0, 6].includes(d.getUTCDay()) || d.toISOString().startsWith("2026-12-25")) return true; const out = addTradingDays(d.toISOString().slice(0, 10), n, ["2026-12-25"]), dow = new Date(`${out}T12:00:00Z`).getUTCDay(); return dow !== 0 && dow !== 6 && out !== "2026-12-25" && out >= d.toISOString().slice(0, 10); }), { numRuns: 500 }); });
});

describe("the tick keeps trading safety ahead of everything else", () => {
  it("every job the schedule can produce has a place in the priority list, and the exit monitor and flatten come before mail and scans", async () => {
    const { PRIORITY } = await import("../lib/jobs");
    const { dueJobs } = await import("../lib/schedule");
    const seen = new Set<string>();
    for (let m = 0; m < 24 * 60 * 6; m++) for (const d of dueJobs(new Date(Date.UTC(2026, 11, 14, 0, 0) + m * 60000), { start: "2026-12-14", end: "2026-12-18" })) seen.add(d.job);
    for (const j of seen) expect(PRIORITY, `${j} is missing from PRIORITY`).toContain(j);
    const at = (j: string) => PRIORITY.indexOf(j);
    expect(at("flatten")).toBeLessThan(at("exit-monitor")); expect(at("exit-monitor")).toBeLessThan(at("intraday-scan")); expect(at("exit-monitor")).toBeLessThan(at("email-poll")); expect(at("evening-report")).toBeLessThan(at("email-poll"));
  });
});
