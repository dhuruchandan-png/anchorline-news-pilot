import { describe, expect, it } from "vitest";
import { withScanLock } from "../lib/jobs";

/** A stand-in for the database: acquire_lock hands the lock to the first caller until it is released. */
function fakeDb() {
  let held: string | null = null; const calls: string[] = [];
  const db = (async (s: TemplateStringsArray, ...v: unknown[]) => {
    const q = s.join("?"); calls.push(q.includes("acquire") ? "acquire" : "release");
    if (q.includes("acquire_lock")) { if (held) return [{ ok: false }]; held = String(v[1]); return [{ ok: true }]; }
    if (q.includes("release_lock")) { if (held === String(v[0])) held = null; return []; }
    throw new Error("unexpected query " + q);
  }) as unknown as Parameters<typeof withScanLock>[0];
  return { db, calls, isHeld: () => held !== null };
}

describe("withScanLock", () => {
  it("lets one scan run and turns the overlapping one away without running it", async () => {
    const { db, isHeld } = fakeDb(); let ran = 0, release!: () => void;
    const first = withScanLock(db, () => new Promise<string>((res) => { ran++; release = () => res("done"); }));
    await new Promise((r) => setTimeout(r, 0));
    const second = await withScanLock(db, async () => { ran++; return "second"; });
    expect(second).toMatchObject({ status: "busy" }); expect(ran).toBe(1); expect(isHeld()).toBe(true);
    release(); await expect(first).resolves.toBe("done"); expect(isHeld()).toBe(false);
  });
  it("frees the lock when the scan throws, so the next minute can run", async () => {
    const { db, isHeld } = fakeDb();
    await expect(withScanLock(db, async () => { throw new Error("boom"); })).rejects.toThrow("boom");
    expect(isHeld()).toBe(false); await expect(withScanLock(db, async () => "again")).resolves.toBe("again");
  });
});
