import { afterEach, describe, expect, it, vi } from "vitest";
import { readWithTimeout } from "../lib/db";

afterEach(() => vi.useRealTimers());

describe("readWithTimeout", () => {
  it("cuts a hung read and retries it, so a stall costs seconds, not a minute", async () => {
    vi.useFakeTimers(); let calls = 0;
    const p = readWithTimeout(() => (++calls === 1 ? new Promise<string>(() => {}) : Promise.resolve("ok")), 6000, 2);
    await vi.advanceTimersByTimeAsync(6001);
    await expect(p).resolves.toBe("ok"); expect(calls).toBe(2);
  });
  it("gives up after the last try and says why", async () => {
    vi.useFakeTimers();
    const p = readWithTimeout(() => new Promise<string>(() => {}), 1000, 2), seen = expect(p).rejects.toThrow("timed out after 1000 ms");
    await vi.advanceTimersByTimeAsync(2500); await seen;
  });
  it("returns a fast read untouched and does not retry a real error forever", async () => {
    await expect(readWithTimeout(() => Promise.resolve(7))).resolves.toBe(7);
    let n = 0; await expect(readWithTimeout(() => { n++; return Promise.reject(new Error("boom")); }, 1000, 2)).rejects.toThrow("boom"); expect(n).toBe(2);
  });
});
