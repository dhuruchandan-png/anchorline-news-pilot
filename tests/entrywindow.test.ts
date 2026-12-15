import { describe, expect, it } from "vitest";
import { planEntries } from "../lib/pipeline/entries";
import type { Cond } from "../lib/pipeline/common";
import { etAt } from "../lib/time";

const c = { timing: { entry_start_et: "09:35", last_entry_et: "15:00", last_entry_et_final_day: "13:00" }, score_threshold: 0.62 } as unknown as Cond;
/** Answers only the conditions read. Any other query (candidates, verdict updates, Alpaca) would throw, so passing proves nothing was touched. */
const db = (async (s: TemplateStringsArray) => { if (s.join("?").includes("from conditions")) return [{ version: 1, values: c }]; throw new Error("touched the queue: " + s.join("?").slice(0, 60)); }) as unknown as Parameters<typeof planEntries>[0];

describe("planEntries outside the entry window", () => {
  it.each([["09:31 (market open, window not yet)", "2026-12-16", "09:31"], ["15:01 (after the last entry)", "2026-12-16", "15:01"], ["before the open", "2026-12-16", "07:40"], ["Fri 13:01 (final day cutoff)", "2026-12-18", "13:01"]])("leaves every candidate alone at %s", async (_n, day, hm) => {
    const r = await planEntries(db, etAt(day, hm), false);
    expect(r).toMatchObject({ placed: 0, candidates: 0, waiting: "entry window closed" });
  });
});
