import { describe, expect, it } from "vitest";
import { auditChecks } from "../lib/pipeline/auditor";
import { remainingSessions } from "../lib/pipeline/entries";
import { closeMath, exitReason, reasonAtFill } from "../lib/pipeline/monitor";
import type { AlpacaOrder } from "../lib/alpaca/client";

const o = (type: string) => ({ type }) as AlpacaOrder;
describe("close math", () => {
  it("computes P&L, return and excess over SPY", () => {
    expect(closeMath({ entry: 100, exit: 108, qty: 10, spyEntry: 500, spyExit: 505 })).toEqual({ pnl: 80, ret: 8, spy: 1, excess: 7 });
  });
  it("a loser that still beat a falling SPY has positive excess (learning keys off excess)", () => {
    expect(closeMath({ entry: 100, exit: 99, qty: 1, spyEntry: 500, spyExit: 490 }).excess).toBeGreaterThan(0);
  });
  it("missing SPY prices fall back to raw return, not NaN", () => expect(closeMath({ entry: 100, exit: 103, qty: 1, spyEntry: null, spyExit: null }).excess).toBe(3));
});
describe("exit reason", () => {
  it("reads the client id suffix first, then the leg type", () => {
    expect(exitReason("ANC-20261215-ABC-X", o("market"))).toBe("TIME_EXIT");
    expect(exitReason("ANC-20261218-ABC-F", o("market"))).toBe("FLATTEN");
    expect(exitReason("leg", o("stop"))).toBe("STOP_HIT");
    expect(exitReason("leg", o("limit"))).toBe("TARGET_HIT");
  });
});
describe("auditor", () => {
  const ok = { equity: 100000, cash: 20000, multiplier: 1, cap: 10, floorPct: 5, positions: [{ symbol: "AAA", marketValue: 8000 }], dbOpen: ["AAA"], overdue: [] as string[], unexplained: [] as string[], badLinks: 0, cited: 1 };
  it("passes a clean account", () => expect(auditChecks(ok).every((c) => c.ok)).toBe(true));
  it("fails a position above the cap", () => expect(auditChecks({ ...ok, positions: [{ symbol: "AAA", marketValue: 12000 }] }).find((c) => c.name === "largest_position")!.ok).toBe(false));
  it("fails on margin, cash floor, mismatch, overdue and unexplained orders", () => {
    const bad = (x: Partial<typeof ok>, n: string) => expect(auditChecks({ ...ok, ...x }).find((c) => c.name === n)!.ok).toBe(false);
    bad({ multiplier: 2 }, "margin_multiplier"); bad({ cash: 1000 }, "cash"); bad({ dbOpen: [] }, "positions_match"); bad({ overdue: ["AAA"] }, "overdue_positions"); bad({ unexplained: ["x"] }, "unexplained_orders");
  });
});
describe("pace", () => {
  it("counts Friday as half a session", () => expect(remainingSessions(new Date("2026-12-14T15:00:00Z"), "2026-12-18")).toBe(4.5));
  it("is half a session on the last day", () => expect(remainingSessions(new Date("2026-12-18T15:00:00Z"), "2026-12-18")).toBe(0.5));
});

describe("reasonAtFill", () => {
  const text = "Bought 13 shares of TSLA at $379.93 (4.9% of the portfolio). Exit plan: stop $350.01, target $429.80.";
  it("replaces the limit price with the price actually paid, and nothing else", () => {
    expect(reasonAtFill(text, 379.93, 378.515385)).toBe("Bought 13 shares of TSLA at $378.52 (4.9% of the portfolio). Exit plan: stop $350.01, target $429.80.");
  });
  it("leaves text alone when the fill equals the limit, the text quotes no price, or a price is missing", () => {
    expect(reasonAtFill(text, 379.93, 379.93)).toBe(text);
    expect(reasonAtFill("A position was taken after the news.", 130.48, 130.42)).toBe("A position was taken after the news.");
    expect(reasonAtFill(text, 379.93, 0)).toBe(text); expect(reasonAtFill(text, NaN, 378)).toBe(text);
  });
  it("handles a thousands separator and does not touch a longer number that contains the price", () => {
    expect(reasonAtFill("Bought 2 at $1,234.50.", 1234.5, 1231)).toBe("Bought 2 at $1,231.00.");
    expect(reasonAtFill("Market cap $3,379.93 billion, bought at $379.93.", 379.93, 378)).toBe("Market cap $3,379.93 billion, bought at $378.00.");
  });
});
