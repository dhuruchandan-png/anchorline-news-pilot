import { beforeEach, describe, expect, it, vi } from "vitest";
import { addTradingDays, tradingDayNumber } from "../lib/time";

const A = vi.hoisted(() => ({ all: [] as unknown[], open: [] as unknown[], positions: [] as unknown[], cancelled: [] as string[], sold: [] as { symbol: string; clientId: string }[], oco: [] as string[], sellFails: new Set<string>() }));
vi.mock("../lib/alpaca/client", () => ({ alpaca: () => ({
  orders: async (s: string) => (s === "open" ? A.open : A.all), positions: async () => A.positions, cancel: async (id: string) => { A.cancelled.push(id); return null; },
  sellMarket: async (o: { symbol: string; clientId: string }) => { if (A.sellFails.has(o.symbol)) throw new Error("403 insufficient qty available"); A.sold.push(o); return {}; },
  oco: async (o: { clientId: string }) => { A.oco.push(o.clientId); return {}; },
}) }));
vi.mock("../lib/email/send", () => ({ sendMail: async () => ({ id: "x", status: "sent" }) }));
import { manageExits, syncOrders } from "../lib/pipeline/monitor";

type Q = { q: string; v: unknown[] };
let calls: Q[], trades: Record<string, Record<string, unknown>>;
const db = ((s: TemplateStringsArray, ...v: unknown[]) => {
  const q = s.join("?").replace(/\s+/g, " "); calls.push({ q, v });
  if (q.includes("from conditions")) return Promise.resolve([{ version: 1, values: { max_hold_trading_days: 3, timing: { time_exit_et: "15:50" } } }]);
  if (q.includes("select * from trades where id")) return Promise.resolve(trades[String(v[0])] ? [trades[String(v[0])]] : []);
  if (q.includes("select * from trades where mode='live' and status='open'")) return Promise.resolve(Object.values(trades).filter((t) => t.status === "open"));
  if (q.includes("from equity_snapshots")) return Promise.resolve([{ spy_price: 500 }]);
  if (q.includes("from sources where")) return Promise.resolve([{ alpha: 5, beta: 5 }]);
  return Promise.resolve([]);
}) as never;
const trade = (o: Record<string, unknown>) => ({ id: "ANC-20261215-ACME", symbol: "ACME", status: "pending", qty: 100, entry_avg_price: 10.02, entry_filled_at: "2026-12-15T14:40:00Z", primary_source_key: "alpaca:x", corroborating_news_ids: null, stop_price: 9.5, target_price: 11, exit_due_at: "2026-12-17T20:50:00Z", ...o });
const ord = (o: Record<string, unknown>) => ({ id: "o1", client_order_id: "ANC-20261215-ACME-E", symbol: "ACME", side: "buy", qty: "100", type: "limit", status: "filled", filled_qty: "100", filled_avg_price: "10.02", limit_price: "10.05", stop_price: null, submitted_at: "2026-12-15T14:36:00Z", filled_at: "2026-12-15T14:40:00Z", legs: null, ...o });
const upd = (frag: string) => calls.find((c) => c.q.includes("update trades set") && c.q.includes(frag));

beforeEach(() => { calls = []; trades = {}; A.all = []; A.open = []; A.positions = []; A.cancelled = []; A.sold = []; A.oco = []; A.sellFails.clear(); });

describe("order sync books fills correctly", () => {
  it("a filled entry opens the trade and sets the sell-by time to 15:50 ET on the third trading day", async () => {
    trades.t = trade({}); A.all = [ord({ legs: [ord({ id: "l1", client_order_id: "u1", side: "sell", type: "limit", status: "new", filled_qty: "0", filled_avg_price: null, filled_at: null }), ord({ id: "l2", client_order_id: "u2", side: "sell", type: "stop", status: "new", filled_qty: "0", filled_avg_price: null, filled_at: null })] })];
    trades["ANC-20261215-ACME"] = trade({});
    const r = await syncOrders(db); expect(r.opened).toBe(1);
    expect(upd("status='open'")?.v).toContain("2026-12-17T20:50:00.000Z"); // Tue is day 1, Thu day 3
  });
  it("a stop leg that fills closes the trade as STOP_HIT with the right loss", async () => {
    trades["ANC-20261215-ACME"] = trade({ status: "open" });
    A.all = [ord({ legs: [ord({ id: "l2", client_order_id: "u2", side: "sell", type: "stop", status: "filled", filled_avg_price: "9.50", filled_at: "2026-12-15T16:00:00Z" })] })];
    expect((await syncOrders(db)).closed).toBe(1);
    const u = upd("status='closed'"); expect(u?.v).toContain("STOP_HIT"); expect(u?.v).toContain(-52); // (9.50 - 10.02) × 100
  });
  it("a target leg that fills is TARGET_HIT", async () => {
    trades["ANC-20261215-ACME"] = trade({ status: "open" });
    A.all = [ord({ legs: [ord({ id: "l1", client_order_id: "u1", side: "sell", type: "limit", status: "filled", filled_avg_price: "11.00", filled_at: "2026-12-16T16:00:00Z" })] })];
    await syncOrders(db); const u = upd("status='closed'"); expect(u?.v).toContain("TARGET_HIT"); expect(u?.v).toContain(98);
  });
  it("a part-filled entry that then expires is a 40-share position, not a cancelled trade", async () => {
    trades["ANC-20261215-ACME"] = trade({});
    A.all = [ord({ status: "expired", filled_qty: "40", filled_at: null })];
    const r = await syncOrders(db); expect(r.opened).toBe(1); expect(r.cancelled).toBe(0); expect(upd("status='open'")?.v).toContain("40");
  });
  it("an entry that never filled is cancelled", async () => {
    trades["ANC-20261215-ACME"] = trade({}); A.all = [ord({ status: "canceled", filled_qty: "0", filled_avg_price: null, filled_at: null })];
    const r = await syncOrders(db); expect(r.cancelled).toBe(1); expect(upd("ENTRY_NOT_FILLED")).toBeTruthy();
  });
  it("the legs of a re-placed OCO belong to their trade, so a stop that fills is still booked", async () => {
    trades["ANC-20261215-ACME"] = trade({ status: "open" });
    A.all = [ord({ id: "oco1", client_order_id: "ANC-20261215-ACME-OCO", side: "sell", type: "limit", status: "canceled", filled_qty: "0", filled_avg_price: null, filled_at: null, legs: [ord({ id: "s1", client_order_id: "u9", side: "sell", type: "stop", status: "filled", filled_avg_price: "9.40", filled_at: "2026-12-16T15:00:00Z" })] })];
    expect((await syncOrders(db)).closed).toBe(1); expect(upd("status='closed'")?.v).toContain("STOP_HIT");
  });
  it("an order that is not ours is ignored, and a repeat sync changes nothing the second time", async () => {
    A.all = [ord({ client_order_id: "someone-else" })]; expect((await syncOrders(db)).opened).toBe(0);
    trades["ANC-20261215-ACME"] = trade({ status: "open" }); A.all = [ord({ status: "filled" })]; expect((await syncOrders(db)).opened).toBe(0); // already open
  });
});

describe("the exit monitor", () => {
  const due = { status: "open", exit_due_at: "2026-12-17T20:50:00Z" };
  const nested = [{ id: "p1", symbol: "ACME", side: "buy", status: "filled", legs: [{ id: "l1", symbol: "ACME", side: "sell", status: "new" }, { id: "l2", symbol: "ACME", side: "sell", status: "held" }] }];
  it("at the time limit it cancels the nested exit legs, then sells at market with the -X id", async () => {
    trades["ANC-20261215-ACME"] = trade(due); A.positions = [{ symbol: "ACME" }]; A.open = nested;
    const r = await manageExits(db, new Date("2026-12-17T20:51:00Z")); expect(A.cancelled.sort()).toEqual(["l1", "l2"]); expect(A.sold).toEqual([{ symbol: "ACME", qty: 100, clientId: "ANC-20261215-ACME-X" }]); expect(r.sold).toBe(1);
  });
  it("before the limit with live legs it does nothing, and with the legs gone it re-places the exits", async () => {
    trades["ANC-20261215-ACME"] = trade({ status: "open" }); A.positions = [{ symbol: "ACME" }]; A.open = nested;
    await manageExits(db, new Date("2026-12-16T16:00:00Z")); expect(A.sold).toEqual([]); expect(A.oco).toEqual([]);
    A.open = []; await manageExits(db, new Date("2026-12-16T16:00:00Z")); expect(A.oco).toEqual(["ANC-20261215-ACME-OCO"]);
  });
  it("legs that already ended are not counted as live exits", async () => {
    trades["ANC-20261215-ACME"] = trade({ status: "open" }); A.positions = [{ symbol: "ACME" }];
    A.open = [{ id: "p1", symbol: "ACME", side: "buy", status: "filled", legs: [{ id: "l1", symbol: "ACME", side: "sell", status: "canceled" }] }];
    await manageExits(db, new Date("2026-12-16T16:00:00Z")); expect(A.oco).toHaveLength(1);
  });
  it("one position that cannot be sold does not stop the others, and is retried (failed is counted)", async () => {
    trades.a = trade({ ...due, id: "ANC-20261215-AAA", symbol: "AAA" }); trades.b = trade({ ...due, id: "ANC-20261215-BBB", symbol: "BBB" });
    A.positions = [{ symbol: "AAA" }, { symbol: "BBB" }]; A.sellFails.add("AAA");
    const r = await manageExits(db, new Date("2026-12-17T20:55:00Z")); expect(r.failed).toBe(1); expect(A.sold.map((s) => s.symbol)).toEqual(["BBB"]);
  });
  it("the pilot-end flatten sells every open position with the -F id", async () => {
    trades.a = trade({ status: "open", id: "ANC-20261218-AAA", symbol: "AAA" }); A.positions = [{ symbol: "AAA" }];
    await manageExits(db, new Date("2026-12-18T20:45:00Z"), { flatten: true }); expect(A.sold).toEqual([{ symbol: "AAA", qty: 100, clientId: "ANC-20261218-AAA-F" }]);
  });
});

describe("trading-day arithmetic", () => {
  it("day numbers match the sell-by date and never exceed 3 for a due position", () => {
    expect(tradingDayNumber("2026-12-15", "2026-12-15")).toBe(1); expect(tradingDayNumber("2026-12-15", "2026-12-17")).toBe(3); expect(tradingDayNumber("2026-12-17", "2026-12-21")).toBe(3); // Thu, Fri, Mon
    for (const start of ["2026-12-14", "2026-12-15", "2026-12-16", "2026-12-17", "2026-12-18"]) for (let n = 1; n <= 6; n++) expect(tradingDayNumber(start, addTradingDays(start, n))).toBe(n);
  });
});
