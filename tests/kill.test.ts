import { describe, expect, it } from "vitest";
import { evaluateKill, type KillInput } from "../lib/engine/kill";

const base: KillInput = { equity: 100000, prevClose: 100000, dayLossHaltPct: 3, closeAllEquity: 90000, lastOrderStatuses: [], active: [] };
describe("kill switches", () => {
  it("is quiet on a normal day", () => expect(evaluateKill(base)).toEqual({ raise: [], clear: [] }));
  it("halts entries on a day loss just past 3% but not at 2.9%", () => {
    expect(evaluateKill({ ...base, equity: 96900 }).raise.map((r) => r.type)).toEqual(["day_loss"]);
    expect(evaluateKill({ ...base, equity: 97100 }).raise).toEqual([]);
  });
  it("closes everything below the equity floor, and only once", () => {
    const d = evaluateKill({ ...base, prevClose: 91000, equity: 89000 });
    expect(d.raise.find((r) => r.type === "equity_floor")?.closeAll).toBe(true);
    expect(evaluateKill({ ...base, prevClose: 91000, equity: 89000, active: ["equity_floor", "day_loss"] }).raise).toEqual([]);
  });
  it("never auto-clears the equity floor", () => expect(evaluateKill({ ...base, active: ["equity_floor"] }).clear).toEqual([]));
  it("clears a day loss once equity recovers", () => expect(evaluateKill({ ...base, active: ["day_loss"] }).clear).toEqual(["day_loss"]));
  it("raises on 3 rejections in a row and clears after a good order", () => {
    expect(evaluateKill({ ...base, lastOrderStatuses: ["rejected", "rejected", "rejected"] }).raise[0].type).toBe("order_rejections");
    expect(evaluateKill({ ...base, lastOrderStatuses: ["filled", "rejected", "rejected"], active: ["order_rejections"] }).clear).toEqual(["order_rejections"]);
  });
});
