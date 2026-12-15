import { describe, expect, it, vi } from "vitest";
import { alpaca } from "../lib/alpaca/client";
import { boot } from "../lib/boot";
import { addTradingDays, inEntryWindow } from "../lib/time";

const env = { ALPACA_KEY_ID: "k", ALPACA_SECRET_KEY: "s" };
describe("alpaca client", () => {
  it("refuses a live URL", () => expect(() => alpaca({ ...env, ALPACA_BASE_URL: "https://api.alpaca.markets" })).toThrow(/paper/));
  it("refuses to start without keys", () => expect(() => alpaca({})).toThrow(/keys/));
  it("sends a bracket with stop, target and the client id", async () => {
    const f = vi.fn(async () => new Response(JSON.stringify({ id: "1" }), { status: 200 }));
    await alpaca(env, f as unknown as typeof fetch).bracket({ symbol: "ABC", qty: 10, limit: 10.005, stop: 9.5, target: 11, clientId: "ANC-20261214-ABC-E" });
    const [url, init] = f.mock.calls[0] as unknown as [string, RequestInit], b = JSON.parse(init.body as string);
    expect(url).toBe("https://paper-api.alpaca.markets/v2/orders");
    expect(b).toMatchObject({ order_class: "bracket", side: "buy", client_order_id: "ANC-20261214-ABC-E", stop_loss: { stop_price: "9.50" }, take_profit: { limit_price: "11.00" } });
  });
  it("reads liquidity from SIP daily bars that end yesterday", async () => {
    const f = vi.fn(async () => new Response(JSON.stringify({ bars: [] }), { status: 200 }));
    await alpaca(env, f as unknown as typeof fetch).bars("ABC", "2026-11-01");
    const url = new URL((f.mock.calls[0] as unknown as [string])[0]);
    expect(url.searchParams.get("feed")).toBe("sip"); expect(url.searchParams.get("end")).toBe(new Date(Date.now() - 864e5).toISOString().slice(0, 10)); // today would be a 403 on the free plan
  });
  it("retries a read once after a network failure, but never re-sends an order", async () => {
    let n = 0; const flaky = vi.fn(async () => { if (++n === 1) throw new TypeError("fetch failed"); return new Response("[]", { status: 200 }); });
    await expect(alpaca(env, flaky as unknown as typeof fetch).positions()).resolves.toEqual([]); expect(flaky).toHaveBeenCalledTimes(2);
    const down = vi.fn(async () => { throw new TypeError("fetch failed"); });
    await expect(alpaca(env, down as unknown as typeof fetch).bracket({ symbol: "ABC", qty: 1, limit: 10, stop: 9, target: 12, clientId: "x-E" })).rejects.toThrow("fetch failed"); expect(down).toHaveBeenCalledTimes(1);
  });
  it("turns an error response into an error, not an empty result", async () => {
    const f = vi.fn(async () => new Response("forbidden", { status: 403 }));
    await expect(alpaca(env, f as unknown as typeof fetch).positions()).rejects.toThrow(/403/);
  });
});
describe("boot and time", () => {
  it("reports missing keys instead of hiding them", () => { const b = boot({ DATABASE_URL: "x" }); expect(b.ok).toBe(false); expect(b.missing).toContain("GEMINI_API_KEY"); });
  it("fails on a live Alpaca URL", () => expect(() => boot({ ALPACA_BASE_URL: "https://api.alpaca.markets" })).toThrow());
  it("counts day 3 across a weekend", () => { expect(addTradingDays("2026-12-17", 3)).toBe("2026-12-21"); expect(addTradingDays("2026-12-14", 3)).toBe("2026-12-16"); });
  it("entry window follows conditions and the final-day cutoff", () => {
    const t = { entry_start_et: "09:35", last_entry_et: "15:00", last_entry_et_final_day: "13:00" };
    expect(inEntryWindow(new Date("2026-12-14T14:40:00Z"), t, "2026-12-18")).toBe(true);   // 09:40 ET
    expect(inEntryWindow(new Date("2026-12-14T14:31:00Z"), t, "2026-12-18")).toBe(false);  // 09:31 ET
    expect(inEntryWindow(new Date("2026-12-18T19:30:00Z"), t, "2026-12-18")).toBe(false);  // 14:30 ET on the final day
  });
});
