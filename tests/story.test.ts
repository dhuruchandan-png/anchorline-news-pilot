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
    const p = emptyLivePilot(false); p.news = [["Tue 11:00", "A", "x", "rejected", "NOT_RELEVANT"], ["Tue 11:01", "B", "x", "rejected", "LOW_MATERIALITY · ABC"], ["Tue 11:02", "C", "x", "queued", "PASSED_GUARDS · XYZ"], ["Tue 11:03", "D", "x", "rejected", "NO_SPECIFIC_EVENT · DEF"], ["Tue 11:04", "E", "x", "traded", "PLANNED · GHI"]];
    expect(stageNews(p, 0).length).toBe(5); expect(stageNews(p, 1).map((n) => n[1])).toEqual(["B", "C", "D", "E"]);
    expect(stageNews(p, 2).map((n) => n[1])).toEqual(["C", "E"]); // "no specific event" is not a specific event
    expect(stageNews(p, 3).map((n) => n[1])).toEqual(["E"]); // a queued candidate has not been scored yet
    p.funnel = [["a", 5], ["b", 4], ["c", 2], ["d", 0], ["e", 0], ["f", 0]];
    expect(titles(p).stand).toContain("1 queued for the open");
  });
});
