import { describe, expect, it } from "vitest";
import { atrPct, stopTarget } from "../lib/engine/exits";
import { pickCorroborators } from "../lib/engine/score";

const band = { stop_pct_min: 3, stop_pct_max: 8, target_pct_min: 5, target_pct_max: 15 };
describe("ATR stops", () => {
  it("needs 15 bars for ATR(14)", () => expect(atrPct(Array.from({ length: 14 }, () => ({ h: 11, l: 9, c: 10 })))).toBeNull());
  it("a steady 2-wide range on a $10 stock is 20%", () => expect(atrPct(Array.from({ length: 15 }, () => ({ h: 11, l: 9, c: 10 })))).toBe(20));
  it("a gap counts in the true range", () => {
    const bars = [...Array.from({ length: 14 }, () => ({ h: 10, l: 10, c: 10 })), { h: 12, l: 12, c: 12 }];
    expect(atrPct(bars)).toBeCloseTo((2 / 14 / 12) * 100, 1);
  });
  it("clamps both ends to the stored bands", () => {
    expect(stopTarget(0.5, band)).toEqual({ stopPct: 3, targetPct: 5 });
    expect(stopTarget(20, band)).toEqual({ stopPct: 8, targetPct: 15 });
    const m = stopTarget(3, band); expect(m.stopPct).toBeCloseTo(4.5); expect(m.targetPct).toBeCloseTo(7.5);
  });
  it("falls back to the middle of each band without ATR", () => expect(stopTarget(null, band)).toEqual({ stopPct: 5.5, targetPct: 10 }));
});

describe("muted-source corroboration", () => {
  const trust = (k: string) => ({ good: 0.6, ok: 0.5, weak: 0.3 }[k] ?? 0.5);
  it("takes only other sources with trust >= 0.50", () => {
    const rows = [{ id: "a", source_key: "good" }, { id: "b", source_key: "weak" }, { id: "c", source_key: "me" }, { id: "d", source_key: "ok" }];
    expect(pickCorroborators(rows, "me", trust, 0.5)).toEqual(["a", "d"]);
  });
  it("nothing corroborates when only weak or the same source reported", () => expect(pickCorroborators([{ id: "b", source_key: "weak" }, { id: "c", source_key: "me" }], "me", trust, 0.5)).toEqual([]));
});
