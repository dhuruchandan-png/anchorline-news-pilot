import { describe, expect, it } from "vitest";
import { body, subject, type RIn, type RTrade } from "../lib/email/report";

const t = (o: Partial<RTrade>): RTrade => ({ symbol: "ABC", qty: 10, entry: 12.5, weightPct: 5.8, reason: "Reported strong Q3.", headline: "ABC beats Q3", source: "prnewswire", url: "https://x.test/a", pnl: null, ret: null, exitNote: null, dueLabel: "Thu 17 Dec", day: 1, holdDays: 3, pct: null, ...o });
const base: RIn = { date: new Date("2026-12-15T14:00:00Z"), equity: 101524, start: 100000, spyRet: 0.4, version: 2, ruleNote: "max 8% per stock", breaches: 0, sold: [], bought: [], stillOpen: [], learning: [], tonight: [], completed: 9, target: 20, pace: "on pace", read: 214, aboutStock: 9, queued: 0, topReasons: [["priced in", 4], ["rumour", 3]], topRejected: [{ headline: "Foo rumoured to merge", code: "RUMOUR_UNCONFIRMED" }], costYesterday: 1.06, appUrl: "https://app.test", first: false };

describe("evening report", () => {
  it("candidates waiting for the open are reported as waiting, not as a skip reason", () => {
    const b = body({ ...base, queued: 3 }); expect(b).toContain("3 passed every check and wait for the open"); expect(b).not.toContain("none passed");
  });
  it("a quiet day says so and lists the top rejected items", () => {
    expect(subject(base)).toMatch(/quiet day: no trades/);
    const b = body(base); expect(b).toContain("Read 214 items; 9 were about a tradable stock; none passed."); expect(b).toContain("RUMOUR_UNCONFIRMED");
  });
  it("a late report leads with why, says so in the subject, and shows no candidate list", () => {
    const r = { ...base, late: "Sent late, on Tue 15 Dec 12:00 IST. The scheduler was not running.", tonight: ["XYZ: something"], first: false };
    expect(subject(r)).toMatch(/sent late$/); const b = body(r);
    expect(b.startsWith("Sent late, on Tue 15 Dec 12:00 IST.")).toBe(true); expect(b).toContain("PACE"); expect(b).not.toContain("XYZ"); expect(b).not.toContain("TONIGHT");
  });
  it("lists sold and bought with links and the sell-by day", () => {
    const r = { ...base, bought: [t({})], sold: [t({ symbol: "NOVA", pnl: 640, ret: 8, exitNote: "target hit" })] };
    expect(subject(r)).toMatch(/1 bought, 1 sold/);
    const b = body(r); expect(b).toContain("NOVA  +$640 (+8.0%)  target hit"); expect(b).toContain("Sell by Thu 17 Dec."); expect(b).toContain("https://x.test/a");
  });
  it("shows the portfolio line with SPY and the dashboard link", () => { const b = body(base); expect(b).toContain("Portfolio $101,524 · +1.52% since $100,000 · SPY +0.40%"); expect(b).toContain("https://app.test/karthik"); });
  it("flags failing rule checks instead of saying all clear", () => expect(body({ ...base, breaches: 2 })).toContain("2 rule check failing"));
  it("does not count a trade bought and sold in the same window as open", () => {
    const a = t({ symbol: "AAA", entry: 10 }), b = t({ symbol: "BBB", entry: 20 }), c = t({ symbol: "CCC", entry: 30 });
    expect(subject({ ...base, bought: [a, b], sold: [a], stillOpen: [c] })).toContain("2 bought, 1 sold · 2 open");
    expect(subject({ ...base, bought: [a], sold: [a] })).toContain("1 bought, 1 sold · 0 open");
  });
});
