import { describe, expect, it } from "vitest";
import { demoPilot } from "../lib/demo";
import { emptyLivePilot } from "../lib/live";
import { derive } from "../lib/pilot";
import { perDay, returns, stageNews, titles } from "../lib/story";

describe("deck titles agree with the data they sit above", () => {
  it("an empty live pilot says it is waiting and never shows NaN or undefined", () => {
    const p = emptyLivePilot(false), t = titles(p);
    for (const v of Object.values(t)) { expect(v).not.toMatch(/NaN|undefined|Infinity/); }
    expect(t.stand).toMatch(/waiting/); expect(t.risk).toMatch(/No position is open: 100% cash/); expect(t.trades).toMatch(/No trade yet/);
    expect(perDay(p).every((d) => d.done + d.open === 0)).toBe(true);
  });
  it("with trades, the counts in the titles equal the counts in the data", () => {
    const p = demoPilot(), { closed, openT, wins } = derive(p), t = titles(p), r = returns(p);
    expect(t.stand).toContain(`${closed.length} of 20`); expect(t.stand).toContain(`${openT.length} open`);
    expect(t.trades).toContain(`${wins} of ${closed.length}`);
    expect(t.perf).toContain(Math.abs(r.diff).toFixed(2));
    expect(perDay(p).reduce((a, d) => a + d.done + d.open, 0)).toBe(p.trades.length); // every demo trade falls on a pilot day
    for (const v of Object.values(t)) expect(v).not.toMatch(/NaN|undefined|Infinity/);
  });
  it("a funnel stage lists only headlines that reached it", () => {
    const p = emptyLivePilot(false); p.news = [["Tue 11:00", "A", "x", "rejected", "NOT_RELEVANT"], ["Tue 11:01", "B", "x", "rejected", "LOW_MATERIALITY · ABC"], ["Tue 11:02", "C", "x", "rejected", "PASSED_GUARDS · XYZ"]];
    expect(stageNews(p, 0).length).toBe(3); expect(stageNews(p, 1).map((n) => n[1])).toEqual(["B", "C"]); expect(stageNews(p, 2).map((n) => n[1])).toEqual(["C"]); expect(stageNews(p, 3).map((n) => n[1])).toEqual(["C"]);
  });
});
