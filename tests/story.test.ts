import { describe, expect, it } from "vitest";
import { demoPilot } from "../lib/demo";
import { emptyLivePilot } from "../lib/live";
import { derive, findTrade, funnelFrom } from "../lib/pilot";
import { perDay, returns, stageNews, titles } from "../lib/story";

describe("funnel counts", () => {
  it("counts every headline once, from its final verdict, and never lets a later stage exceed an earlier one", () => {
    const f = funnelFrom({ NOT_RELEVANT: 60, TICKER_UNVERIFIED: 10, LOW_MATERIALITY: 100, NO_SPECIFIC_EVENT: 5, PASSED_GUARDS: 8, BELOW_THRESHOLD: 4, BEARISH_NO_POSITION: 3, PRICED_IN: 2, CAP_EXCEEDED: 1, TRADED: 6, ORDER_REJECTED: 1 }, 5);
    expect(f.map((x) => x[1])).toEqual([200, 130, 25, 10, 7, 5]);
    for (let i = 1; i < f.length; i++) expect(f[i][1]).toBeLessThanOrEqual(f[i - 1][1]);
  });
  it("an unknown verdict code is read but never counted as passing a check", () => {
    expect(funnelFrom({ SOMETHING_NEW: 3 }, 0).map((x) => x[1])).toEqual([3, 3, 3, 0, 0, 0]);
  });
  it("an empty pilot is six zeros", () => { expect(funnelFrom({}, 0).map((x) => x[1])).toEqual([0, 0, 0, 0, 0, 0]); });
});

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

describe("findTrade", () => {
  const p = demoPilot(), t = { ...p.trades[0], orders: [{ cid: `${p.trades[0].id}-E`, kind: "entry", status: "filled", qty: 1, avg: 1, at: "" }, { cid: "B76D160B-3154-4a31-99e3-e7d7d533f92d", kind: "stop", status: "held", qty: 1, avg: null, at: "" }] };
  it("finds a trade by its id, by our -E id, and by the random id Alpaca gives a stop or target leg (any case)", () => {
    expect(findTrade([t], t.id)?.id).toBe(t.id); expect(findTrade([t], `${t.id}-E`)?.id).toBe(t.id);
    expect(findTrade([t], "b76d160b-3154-4a31-99e3-e7d7d533f92d")?.id).toBe(t.id); expect(findTrade([t], "  B76D160B-3154-4A31-99E3-E7D7D533F92D ")?.id).toBe(t.id);
  });
  it("does not match an id it does not hold", () => { expect(findTrade([t], "b76d160b-3154-4a31-99e3-e7d7d533f9")).toBeUndefined(); expect(findTrade([t], "nope")).toBeUndefined(); });
});
